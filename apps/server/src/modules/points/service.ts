import { desc, eq, sql } from 'drizzle-orm';
import type {
  AiTokenPricing,
  BillingType,
  PerCallPricing,
  PointLogItem,
  ServiceCostItem,
  ServicePricing,
} from '@mark-tools/shared';
import { db } from '../../core/db';
import { AppError } from '../../core/errors';
import { users } from '../auth/schema';
import { pointLogs, serviceCosts } from './schema';

export const SERVICE_KEYS = {
  EMAIL_SEND: 'email_send',
  BWG_API: 'bwg_api',
} as const;

interface DefaultServiceCost {
  serviceKey: string;
  name: string;
  billingType: BillingType;
  pricing: ServicePricing;
}

const DEFAULT_SERVICE_COSTS: DefaultServiceCost[] = [
  {
    serviceKey: SERVICE_KEYS.EMAIL_SEND,
    name: '发送邮件',
    billingType: 'per_call',
    pricing: { cost: 1 },
  },
  {
    serviceKey: SERVICE_KEYS.BWG_API,
    name: '搬瓦工接口访问',
    billingType: 'per_call',
    pricing: { cost: 1 },
  },
];

export interface AiTokenUsage {
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
}

/** 启动时幂等写入内置服务默认计费配置（已存在则保留管理员修改） */
export async function ensureDefaultServiceCosts(): Promise<void> {
  for (const item of DEFAULT_SERVICE_COSTS) {
    await db
      .insert(serviceCosts)
      .values(item)
      .onDuplicateKeyUpdate({ set: { serviceKey: item.serviceKey } });
  }
}

/** 查询全部服务计费配置 */
export async function listServiceCosts(): Promise<ServiceCostItem[]> {
  const rows = await db.select().from(serviceCosts);
  return rows.map((row) => ({
    serviceKey: row.serviceKey,
    name: row.name,
    billingType: row.billingType,
    pricing: row.pricing,
    updatedAt: row.updatedAt.toISOString(),
  }));
}

/** 查询单个服务计费配置 */
async function getServiceCost(serviceKey: string) {
  const [row] = await db
    .select()
    .from(serviceCosts)
    .where(eq(serviceCosts.serviceKey, serviceKey))
    .limit(1);

  if (!row) {
    throw new AppError(500, `未找到服务计费配置：${serviceKey}`);
  }
  return row;
}

/** 判断服务配置是否免费 */
function isFreeService(billingType: BillingType, pricing: ServicePricing): boolean {
  if (billingType === 'per_call') {
    return (pricing as PerCallPricing).cost === 0;
  }
  const p = pricing as AiTokenPricing;
  return p.inputCost === 0 && p.cacheCost === 0 && p.outputCost === 0;
}

/** 执行业务前检查用户点数是否大于 0（免费服务直接放行） */
export async function assertHasPoints(userId: number, serviceKey: string): Promise<void> {
  const config = await getServiceCost(serviceKey);
  if (isFreeService(config.billingType, config.pricing)) {
    return;
  }

  const [user] = await db
    .select({ points: users.points })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user || user.points <= 0) {
    throw new AppError(402, '点数不足');
  }
}

/** 在事务内变动用户点数（允许为负）并写入变动流水 */
async function applyPointsDelta(
  userId: number,
  delta: number,
  serviceKey: string | null,
  remark?: string,
): Promise<number> {
  return db.transaction(async (tx) => {
    const [exists] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!exists) {
      throw new AppError(404, '用户不存在');
    }

    await tx
      .update(users)
      .set({ points: sql`${users.points} + ${delta}` })
      .where(eq(users.id, userId));

    const [updated] = await tx
      .select({ points: users.points })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    await tx.insert(pointLogs).values({
      userId,
      delta,
      balanceAfter: updated.points,
      serviceKey,
      remark: remark ?? null,
    });

    return updated.points;
  });
}

/** 按次服务执行成功后扣减点数并记流水 */
export async function deductPerCall(
  userId: number,
  serviceKey: string,
  remark?: string,
): Promise<number> {
  const config = await getServiceCost(serviceKey);
  const { cost } = config.pricing as PerCallPricing;
  if (cost <= 0) return 0;

  await applyPointsDelta(userId, -cost, serviceKey, remark);
  return cost;
}

/** AI Token 服务执行成功后按输入/缓存/输出三项合并算费、扣减并记 1 条流水 */
export async function deductAiTokens(
  userId: number,
  serviceKey: string,
  usage: AiTokenUsage,
  remark?: string,
): Promise<number> {
  const config = await getServiceCost(serviceKey);
  const { unitSize, inputCost, cacheCost, outputCost } = config.pricing as AiTokenPricing;
  const raw =
    usage.inputTokens * inputCost +
    usage.cachedTokens * cacheCost +
    usage.outputTokens * outputCost;
  const amount = Math.ceil(raw / unitSize);
  if (amount <= 0) return 0;

  const usageNote = `输入 ${usage.inputTokens} / 缓存 ${usage.cachedTokens} / 输出 ${usage.outputTokens} token`;
  const finalRemark = remark ? `${remark}（${usageNote}）` : usageNote;
  await applyPointsDelta(userId, -amount, serviceKey, finalRemark);
  return amount;
}

/** 管理员手动增减用户点数并记流水 */
export async function adjustUserPoints(
  userId: number,
  delta: number,
  remark?: string,
): Promise<number> {
  return applyPointsDelta(userId, delta, null, remark || (delta > 0 ? '管理员充值' : '管理员扣减'));
}

/** 管理员更新服务计费配置 */
export async function updateServiceCost(
  serviceKey: string,
  billingType: BillingType,
  pricing: ServicePricing,
): Promise<ServiceCostItem> {
  const existing = await getServiceCost(serviceKey);
  if (existing.billingType !== billingType) {
    throw new AppError(400, '计费类型不匹配');
  }

  await db
    .update(serviceCosts)
    .set({ pricing })
    .where(eq(serviceCosts.serviceKey, serviceKey));

  const updated = await getServiceCost(serviceKey);
  return {
    serviceKey: updated.serviceKey,
    name: updated.name,
    billingType: updated.billingType,
    pricing: updated.pricing,
    updatedAt: updated.updatedAt.toISOString(),
  };
}

/** 查询指定用户近期点数变动流水 */
export async function listUserPointLogs(userId: number, limit = 100): Promise<PointLogItem[]> {
  const rows = await db
    .select()
    .from(pointLogs)
    .where(eq(pointLogs.userId, userId))
    .orderBy(desc(pointLogs.id))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    delta: row.delta,
    balanceAfter: row.balanceAfter,
    serviceKey: row.serviceKey,
    remark: row.remark,
    createdAt: row.createdAt.toISOString(),
  }));
}
