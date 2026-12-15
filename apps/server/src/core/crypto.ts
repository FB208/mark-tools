import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

/** 使用 Node 内置 scrypt 生成带盐密码哈希 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/** 校验明文密码与 scrypt 哈希是否匹配 */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  const derived = scryptSync(password, salt, 64);
  return timingSafeEqual(derived, Buffer.from(hash, 'hex'));
}

/** 计算字符串的 SHA-256 十六进制摘要（用于存储 API Key 哈希） */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** 生成指定字节长度的十六进制随机令牌 */
export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString('hex');
}
