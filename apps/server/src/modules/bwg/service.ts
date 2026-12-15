import { eq } from 'drizzle-orm';
import type { BwgServerItem } from '@mark-tools/shared';
import { db } from '../../core/db';
import { AppError } from '../../core/errors';
import { sendMail } from '../../core/mailer';
import { users } from '../auth/schema';
import { assertHasPoints, deductPerCall, SERVICE_KEYS } from '../points/service';
import { bwgServers } from './schema';

const POLL_INTERVAL_MS = 2 * 60 * 60 * 1000;
const ALERT_THRESHOLDS = [90, 60, 30] as const;

interface KiwiVmServiceInfo {
  error: number;
  message?: string;
  plan_monthly_data?: number;
  data_counter?: number;
  monthly_data_multiplier?: number;
  data_next_reset?: number;
}

export interface BwgUsageSnapshot {
  totalBytes: number;
  usedBytes: number;
  nextResetTs: number;
}

/** 格式化字节数为易读的流量单位 */
function formatBytes(bytes: number): string {
  const safe = Math.max(0, bytes);
  if (safe >= 1024 ** 4) return `${(safe / 1024 ** 4).toFixed(2)} TB`;
  if (safe >= 1024 ** 3) return `${(safe / 1024 ** 3).toFixed(2)} GB`;
  return `${(safe / 1024 ** 2).toFixed(1)} MB`;
}

/** 对 API Key 做脱敏展示 */
export function maskApiKey(apiKey: string): string {
  if (apiKey.length <= 10) return '••••••••';
  return `${apiKey.slice(0, 6)}••••${apiKey.slice(-4)}`;
}

/** 将数据库行转换为前端视图对象 */
export function toBwgServerItem(row: typeof bwgServers.$inferSelect): BwgServerItem {
  const hasUsage = row.totalBytes !== null && row.usedBytes !== null;
  const remainingBytes = hasUsage ? Math.max(0, row.totalBytes! - row.usedBytes!) : null;
  const usagePercent =
    hasUsage && row.totalBytes! > 0
      ? Number(((row.usedBytes! / row.totalBytes!) * 100).toFixed(1))
      : null;

  return {
    id: row.id,
    name: row.name,
    veid: row.veid,
    apiKeyMasked: maskApiKey(row.apiKey),
    totalBytes: row.totalBytes,
    usedBytes: row.usedBytes,
    remainingBytes,
    usagePercent,
    nextResetAt: row.nextResetTs ? new Date(row.nextResetTs * 1000).toISOString() : null,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    lastError: row.lastError,
    notifiedThreshold: row.notifiedThreshold,
    createdAt: row.createdAt.toISOString(),
  };
}

/** 调用搬瓦工 KiwiVM API 获取单台服务器的流量信息 */
export async function fetchBwgUsage(veid: string, apiKey: string): Promise<BwgUsageSnapshot> {
  const url = `https://api.64clouds.com/v1/getServiceInfo?veid=${encodeURIComponent(veid)}&api_key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });

  if (!res.ok) {
    throw new AppError(502, `搬瓦工接口请求失败（HTTP ${res.status}）`);
  }

  const data = (await res.json()) as KiwiVmServiceInfo;
  if (data.error !== 0) {
    throw new AppError(400, data.message || `搬瓦工接口返回错误（code: ${data.error}）`);
  }

  const multiplier = Number(data.monthly_data_multiplier) || 1;
  return {
    totalBytes: Math.round(Number(data.plan_monthly_data ?? 0) * multiplier),
    usedBytes: Math.round(Number(data.data_counter ?? 0) * multiplier),
    nextResetTs: Number(data.data_next_reset ?? 0),
  };
}

/** 带点数校验与成功后扣减的搬瓦工接口请求封装 */
export async function fetchBwgUsageWithBilling(
  userId: number,
  veid: string,
  apiKey: string,
  serverName: string,
): Promise<BwgUsageSnapshot> {
  await assertHasPoints(userId, SERVICE_KEYS.BWG_API);
  const usage = await fetchBwgUsage(veid, apiKey);
  await deductPerCall(userId, SERVICE_KEYS.BWG_API, serverName);
  return usage;
}

/** 计算当前使用率命中的最高提醒档位（0 / 30 / 60 / 90） */
function calcHitThreshold(totalBytes: number, usedBytes: number): number {
  if (totalBytes <= 0) return 0;
  const percent = (usedBytes / totalBytes) * 100;
  for (const threshold of ALERT_THRESHOLDS) {
    if (percent >= threshold) return threshold;
  }
  return 0;
}

/** 发送流量超阈值提醒邮件 */
async function sendTrafficAlertMail(
  email: string,
  serverName: string,
  threshold: number,
  usage: BwgUsageSnapshot,
): Promise<void> {
  const remainingBytes = Math.max(0, usage.totalBytes - usage.usedBytes);
  const percent = usage.totalBytes > 0 ? ((usage.usedBytes / usage.totalBytes) * 100).toFixed(1) : '0.0';
  const resetText = usage.nextResetTs
    ? new Date(usage.nextResetTs * 1000).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
    : '-';

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;max-width:460px;margin:0 auto;padding:24px;background:#f4f5f4;border-radius:16px;color:#0e1913;">
      <div style="background:#ffffff;border-radius:12px;padding:24px;border:1px solid rgba(14,25,19,0.08);">
        <div style="font-size:15px;font-weight:600;margin-bottom:8px;">搬瓦工流量提醒 · ${serverName}</div>
        <div style="font-size:28px;font-weight:700;color:${threshold >= 90 ? '#b91c1c' : '#0d6637'};margin:12px 0;">已使用 ${percent}%</div>
        <div style="font-size:13px;line-height:1.8;color:#505e56;">
          <div>触发档位：${threshold}%</div>
          <div>已用流量：${formatBytes(usage.usedBytes)}</div>
          <div>剩余流量：${formatBytes(remainingBytes)}</div>
          <div>总流量：${formatBytes(usage.totalBytes)}</div>
          <div>下次重置：${resetText}</div>
        </div>
      </div>
    </div>
  `;

  await sendMail(email, `[搬瓦工流量提醒] ${serverName} 已使用 ${percent}%（超过 ${threshold}%）`, html);
}

/** 同步单台服务器流量并根据阈值发送提醒邮件 */
export async function syncBwgServer(
  serverId: number,
  prefetchedUsage?: BwgUsageSnapshot,
): Promise<BwgServerItem> {
  const [record] = await db
    .select({
      server: bwgServers,
      userEmail: users.email,
    })
    .from(bwgServers)
    .innerJoin(users, eq(bwgServers.userId, users.id))
    .where(eq(bwgServers.id, serverId))
    .limit(1);

  if (!record) {
    throw new AppError(404, '服务器配置不存在');
  }

  const { server, userEmail } = record;
  const usage =
    prefetchedUsage ??
    (await fetchBwgUsageWithBilling(server.userId, server.veid, server.apiKey, server.name));

  // 进入新计费周期后重置已提醒档位
  const baseNotified = server.nextResetTs === usage.nextResetTs ? server.notifiedThreshold : 0;
  const hitThreshold = calcHitThreshold(usage.totalBytes, usage.usedBytes);
  let nextNotified = baseNotified;
  let mailWarning: string | null = null;

  if (hitThreshold > baseNotified) {
    try {
      await assertHasPoints(server.userId, SERVICE_KEYS.EMAIL_SEND);
      await sendTrafficAlertMail(userEmail, server.name, hitThreshold, usage);
      await deductPerCall(server.userId, SERVICE_KEYS.EMAIL_SEND, `搬瓦工提醒 ${server.name}`);
      nextNotified = hitThreshold;
    } catch (err) {
      if (err instanceof AppError && err.status === 402) {
        mailWarning = '流量提醒邮件未发送：点数不足';
      } else {
        throw err;
      }
    }
  }

  const now = new Date();
  await db
    .update(bwgServers)
    .set({
      totalBytes: usage.totalBytes,
      usedBytes: usage.usedBytes,
      nextResetTs: usage.nextResetTs,
      notifiedThreshold: nextNotified,
      lastSyncedAt: now,
      lastError: mailWarning,
    })
    .where(eq(bwgServers.id, server.id));

  return toBwgServerItem({
    ...server,
    totalBytes: usage.totalBytes,
    usedBytes: usage.usedBytes,
    nextResetTs: usage.nextResetTs,
    notifiedThreshold: nextNotified,
    lastSyncedAt: now,
    lastError: mailWarning,
  });
}

/** 启动搬瓦工流量定时巡检（每 2 小时执行一次） */
export function startBwgMonitorScheduler(): void {
  const runOnce = async () => {
    const rows = await db.select({ id: bwgServers.id }).from(bwgServers);
    for (const row of rows) {
      try {
        await syncBwgServer(row.id);
      } catch (err) {
        const message = err instanceof Error ? err.message.slice(0, 250) : '同步失败';
        console.error(`[bwg monitor] server #${row.id} sync failed:`, err);
        await db
          .update(bwgServers)
          .set({ lastError: message, lastSyncedAt: new Date() })
          .where(eq(bwgServers.id, row.id));
      }
    }
  };

  setInterval(() => {
    void runOnce();
  }, POLL_INTERVAL_MS);
}
