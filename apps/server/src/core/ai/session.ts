import { redis } from '../redis';
import type { AiHistoryItem } from './types';

/** 对话历史在 Redis 中的滑动有效期（30 天） */
const AI_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;

/** 构造按用户与业务会话 ID 隔离的 Redis Key */
function buildSessionKey(userId: number, sessionId: string): string {
  return `ai:session:${userId}:${sessionId}`;
}

/** 读取指定业务会话的完整历史记录 */
export async function getAiSessionHistory(
  userId: number,
  sessionId: string,
): Promise<AiHistoryItem[]> {
  const rows = await redis.lrange(buildSessionKey(userId, sessionId), 0, -1);
  return rows.map((raw) => JSON.parse(raw) as AiHistoryItem);
}

/** 追加本轮新增的历史记录并将该会话滑动续期 30 天 */
export async function appendAiSessionHistory(
  userId: number,
  sessionId: string,
  items: AiHistoryItem[],
): Promise<void> {
  if (items.length === 0) return;

  const key = buildSessionKey(userId, sessionId);
  const serialized = items.map((item) => JSON.stringify(item));
  await redis.pipeline().rpush(key, ...serialized).expire(key, AI_SESSION_TTL_SECONDS).exec();
}

/** 清空指定业务会话的历史记录 */
export async function clearAiSession(userId: number, sessionId: string): Promise<void> {
  await redis.del(buildSessionKey(userId, sessionId));
}
