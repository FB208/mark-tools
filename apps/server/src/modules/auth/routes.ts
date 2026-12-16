import { eq, or } from 'drizzle-orm';
import { Hono } from 'hono';
import {
  changePasswordSchema,
  loginEmailSchema,
  loginPasswordSchema,
  registerSchema,
  sendAuthCodeSchema,
} from '@mark-tools/shared';
import { db } from '../../core/db';
import { hashPassword, randomToken, verifyPassword } from '../../core/crypto';
import { AppError, parseBody } from '../../core/errors';
import {
  createSession,
  destroySession,
  sessionAuth,
  type AuthEnv,
} from '../../core/middleware/session-auth';
import { sendEmailCode, verifyEmailCode } from '../email-code/service';
import { users } from './schema';

/** 网页认证与账号路由（/api/auth） */
export const authRoutes = new Hono<AuthEnv>();

authRoutes.post('/email-code', async (c) => {
  const { email } = await parseBody(c, sendAuthCodeSchema);
  const result = await sendEmailCode(email);
  return c.json(result);
});

authRoutes.post('/register', async (c) => {
  const { username, email, password, code } = await parseBody(c, registerSchema);
  const normalizedEmail = email.toLowerCase();

  const ok = await verifyEmailCode(normalizedEmail, code);
  if (!ok) {
    throw new AppError(400, '验证码无效或已过期');
  }

  const [conflict] = await db
    .select({ id: users.id, email: users.email, username: users.username })
    .from(users)
    .where(or(eq(users.email, normalizedEmail), eq(users.username, username)))
    .limit(1);

  if (conflict) {
    throw new AppError(400, conflict.email === normalizedEmail ? '邮箱已被注册' : '用户名已被占用');
  }

  const [inserted] = await db
    .insert(users)
    .values({
      username,
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      role: 'user',
      enabled: true,
    })
    .$returningId();

  await createSession(c, inserted.id);
  return c.json({
    user: { id: inserted.id, username, email: normalizedEmail, role: 'user' as const, points: 0 },
  });
});

authRoutes.post('/login/password', async (c) => {
  const { account, password } = await parseBody(c, loginPasswordSchema);
  const normalized = account.toLowerCase();

  const [user] = await db
    .select()
    .from(users)
    .where(or(eq(users.username, account), eq(users.email, normalized)))
    .limit(1);

  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    throw new AppError(401, '账号或密码错误');
  }
  if (!user.enabled) {
    throw new AppError(403, '账号已停用');
  }

  await createSession(c, user.id);
  return c.json({
    user: { id: user.id, username: user.username, email: user.email, role: user.role, points: user.points },
  });
});

authRoutes.post('/login/email', async (c) => {
  const { email, code } = await parseBody(c, loginEmailSchema);
  const normalizedEmail = email.toLowerCase();

  const ok = await verifyEmailCode(normalizedEmail, code);
  if (!ok) {
    throw new AppError(400, '验证码无效或已过期');
  }

  let [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!user) {
    const baseName = normalizedEmail.split('@')[0].slice(0, 20) || 'user';
    const username = `${baseName}_${randomToken(3)}`;
    const [inserted] = await db
      .insert(users)
      .values({
        username,
        email: normalizedEmail,
        role: 'user',
        enabled: true,
      })
      .$returningId();

    await createSession(c, inserted.id);
    return c.json({
      user: { id: inserted.id, username, email: normalizedEmail, role: 'user' as const },
    });
  }

  if (!user.enabled) {
    throw new AppError(403, '账号已停用');
  }

  await createSession(c, user.id);
  return c.json({
    user: { id: user.id, username: user.username, email: user.email, role: user.role, points: user.points },
  });
});

authRoutes.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

authRoutes.get('/me', sessionAuth, (c) => {
  return c.json({ user: c.get('user') });
});

/** 当前登录用户通过邮箱验证码修改密码 */
authRoutes.post('/password', sessionAuth, async (c) => {
  const { code, newPassword } = await parseBody(c, changePasswordSchema);
  const currentUser = c.get('user');

  const ok = await verifyEmailCode(currentUser.email, code);
  if (!ok) {
    throw new AppError(400, '验证码无效或已过期');
  }

  await db
    .update(users)
    .set({ passwordHash: hashPassword(newPassword) })
    .where(eq(users.id, currentUser.id));

  return c.json({ ok: true });
});
