import Redis from 'ioredis';
import { env } from '../env';

/** Redis 客户端实例（用于登录 Session、邮箱验证码、API Key 缓存） */
export const redis = new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 3,
});
