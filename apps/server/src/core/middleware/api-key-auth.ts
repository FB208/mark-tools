import { eq } from 'drizzle-orm';
import type { MiddlewareHandler } from 'hono';
import { db } from '../db';
import { redis } from '../redis';
import { sha256 } from '../crypto';
import { AppError } from '../errors';
import { apiKeys } from '../../modules/api-keys/schema';

const API_KEY_CACHE_TTL = 300;

interface CachedApiKey {
  id: number;
  userId: number;
  enabled: boolean;
}

export interface ApiKeyEnv {
  Variables: {
    apiKey: CachedApiKey;
  };
}

/** 清除单个 API Key 的 Redis 鉴权缓存 */
export async function invalidateApiKeyCache(keyHash: string): Promise<void> {
  await redis.del(`mt:apikey:${keyHash}`);
}

/** 校验对外 /api/v1/* 请求头中的 OpenAI 风格单 API Key */
export const apiKeyAuth: MiddlewareHandler<ApiKeyEnv> = async (c, next) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    throw new AppError(401, '缺少有效 API Key');
  }

  const rawKey = authHeader.slice(7).trim();
  if (!rawKey.startsWith('mt_')) {
    throw new AppError(401, 'API Key 格式无效');
  }

  const keyHash = sha256(rawKey);
  const cacheKey = `mt:apikey:${keyHash}`;
  const cached = await redis.get(cacheKey);

  let record: CachedApiKey | undefined;
  if (cached) {
    record = JSON.parse(cached) as CachedApiKey;
  } else {
    const [row] = await db
      .select({
        id: apiKeys.id,
        userId: apiKeys.userId,
        enabled: apiKeys.enabled,
      })
      .from(apiKeys)
      .where(eq(apiKeys.keyHash, keyHash))
      .limit(1);

    if (row) {
      record = row;
      await redis.set(cacheKey, JSON.stringify(row), 'EX', API_KEY_CACHE_TTL);
    }
  }

  if (!record || !record.enabled) {
    throw new AppError(401, 'API Key 无效或已停用');
  }

  c.set('apiKey', record);
  // 异步更新最后使用时间，不阻塞主请求
  void db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, record.id));
  await next();
};
