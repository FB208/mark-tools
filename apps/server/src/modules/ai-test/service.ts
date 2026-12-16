import type { AiTestHistoryItem, AiTestSessionItem } from '@mark-tools/shared';
import {
  clearAiSession,
  getAiSessionHistory,
  type AiFunctionTool,
  type AiHistoryItem,
} from '../../core/ai';
import { redis } from '../../core/redis';

const SESSION_META_TTL_SECONDS = 30 * 24 * 60 * 60;

/** 构造管理员对话测试会话列表的 Redis Hash Key */
function buildMetaKey(userId: number): string {
  return `ai:test:sessions:${userId}`;
}

/** 内置测试工具：获取服务器当前时间（无参数，兼容所有模型） */
export const currentTimeTool: AiFunctionTool = {
  type: 'function',
  name: 'get_current_time',
  description: '获取服务器当前北京时间、UTC 时间与毫秒时间戳',
  parameters: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  strict: false,
  execute: () => {
    const now = new Date();
    return JSON.stringify({
      beijing: now.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }),
      utc: now.toISOString(),
      timestamp: now.getTime(),
    });
  },
};

/** 查询当前管理员全部有效对话测试会话（过滤已过期的 Redis 会话，按最近活跃倒序） */
export async function listTestSessions(userId: number): Promise<AiTestSessionItem[]> {
  const metaKey = buildMetaKey(userId);
  const rawMap = await redis.hgetall(metaKey);
  const entries = Object.entries(rawMap);
  if (entries.length === 0) return [];

  const checkPipeline = redis.pipeline();
  for (const [sessionId] of entries) {
    checkPipeline.exists(`ai:session:${userId}:${sessionId}`);
  }
  const results = await checkPipeline.exec();

  const active: AiTestSessionItem[] = [];
  const expiredIds: string[] = [];

  entries.forEach(([sessionId, raw], idx) => {
    const exists = results?.[idx]?.[1] === 1;
    if (exists) {
      active.push(JSON.parse(raw) as AiTestSessionItem);
    } else {
      expiredIds.push(sessionId);
    }
  });

  if (expiredIds.length > 0) {
    await redis.hdel(metaKey, ...expiredIds);
  }

  return active.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 读取指定会话的历史记录并转换为对话测试展示结构 */
export async function getTestSessionMessages(
  userId: number,
  sessionId: string,
): Promise<AiTestHistoryItem[]> {
  const history = await getAiSessionHistory(userId, sessionId);
  return history.map((item: AiHistoryItem): AiTestHistoryItem => {
    if ('role' in item) {
      if (item.role === 'user') {
        const text =
          typeof item.content === 'string'
            ? item.content
            : item.content
                .filter((p) => p.type === 'input_text')
                .map((p) => p.text)
                .join('\n');
        return { role: 'user', content: text };
      }
      return { role: 'assistant', content: item.content };
    }
    return item;
  });
}

/** 创建或刷新会话列表元数据，并滑动续期 30 天 */
export async function upsertTestSessionMeta(
  userId: number,
  sessionId: string,
  fallbackTitle: string,
): Promise<AiTestSessionItem> {
  const metaKey = buildMetaKey(userId);
  const existingRaw = await redis.hget(metaKey, sessionId);
  const existing = existingRaw ? (JSON.parse(existingRaw) as AiTestSessionItem) : null;

  const item: AiTestSessionItem = {
    id: sessionId,
    title: existing?.title || fallbackTitle,
    updatedAt: new Date().toISOString(),
  };

  await redis
    .pipeline()
    .hset(metaKey, sessionId, JSON.stringify(item))
    .expire(metaKey, SESSION_META_TTL_SECONDS)
    .exec();

  return item;
}

/** 删除指定会话及其 Redis 对话历史 */
export async function deleteTestSession(userId: number, sessionId: string): Promise<void> {
  await Promise.all([
    clearAiSession(userId, sessionId),
    redis.hdel(buildMetaKey(userId), sessionId),
  ]);
}
