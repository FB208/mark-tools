import { eq } from 'drizzle-orm';
import { db } from '../../core/db';
import { hashPassword } from '../../core/crypto';
import { env } from '../../env';
import { users } from './schema';

/** 首次启动时若无管理员且环境变量已配置，自动创建初始管理员 */
export async function ensureInitialAdmin(): Promise<void> {
  if (!env.ADMIN_EMAIL || !env.ADMIN_USERNAME || !env.ADMIN_PASSWORD) {
    return;
  }

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'admin'))
    .limit(1);

  if (existing) {
    return;
  }

  await db.insert(users).values({
    username: env.ADMIN_USERNAME,
    email: env.ADMIN_EMAIL.toLowerCase(),
    passwordHash: hashPassword(env.ADMIN_PASSWORD),
    role: 'admin',
    enabled: true,
  });
}
