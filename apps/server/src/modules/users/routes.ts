import { desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { updateUserSchema } from '@mark-tools/shared';
import { db } from '../../core/db';
import { AppError, parseBody } from '../../core/errors';
import { requireAdmin, sessionAuth, type AuthEnv } from '../../core/middleware/session-auth';
import { users } from '../auth/schema';

/** 管理员用户管理路由（/api/admin/users） */
export const adminUserRoutes = new Hono<AuthEnv>();

adminUserRoutes.use('*', sessionAuth, requireAdmin);

adminUserRoutes.get('/', async (c) => {
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      role: users.role,
      enabled: users.enabled,
      points: users.points,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt));

  return c.json({ items: rows });
});

adminUserRoutes.patch('/:id', async (c) => {
  const currentUser = c.get('user');
  const id = Number(c.req.param('id'));
  const patch = await parseBody(c, updateUserSchema);

  if (id === currentUser.id && patch.enabled === false) {
    throw new AppError(400, '不能停用当前登录管理员账号');
  }

  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.id, id)).limit(1);
  if (!exists) {
    throw new AppError(404, '用户不存在');
  }

  await db.update(users).set(patch).where(eq(users.id, id));
  return c.json({ ok: true });
});
