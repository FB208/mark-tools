import { eq } from 'drizzle-orm';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { UserRole } from '@mark-tools/shared';
import { db } from '../db';
import { redis } from '../redis';
import { randomToken } from '../crypto';
import { AppError } from '../errors';
import { users } from '../../modules/auth/schema';

export const SESSION_COOKIE = 'mt_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export interface SessionUser {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  points: number;
}

export interface AuthEnv {
  Variables: {
    user: SessionUser;
  };
}

/** 创建 Redis 登录会话并写入 HttpOnly Cookie */
export async function createSession(c: Context, userId: number): Promise<void> {
  const sessionId = randomToken(24);
  await redis.set(`mt:sess:${sessionId}`, String(userId), 'EX', SESSION_TTL_SECONDS);
  setCookie(c, SESSION_COOKIE, sessionId, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** 销毁当前登录会话并清除 Cookie */
export async function destroySession(c: Context): Promise<void> {
  const sessionId = getCookie(c, SESSION_COOKIE);
  if (sessionId) {
    await redis.del(`mt:sess:${sessionId}`);
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

/** 校验网页端 Session Cookie 并注入当前用户信息 */
export const sessionAuth: MiddlewareHandler<AuthEnv> = async (c, next) => {
  const sessionId = getCookie(c, SESSION_COOKIE);
  if (!sessionId) {
    throw new AppError(401, '未登录');
  }

  const userIdStr = await redis.get(`mt:sess:${sessionId}`);
  if (!userIdStr) {
    throw new AppError(401, '登录已过期');
  }

  const [user] = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      role: users.role,
      enabled: users.enabled,
      points: users.points,
    })
    .from(users)
    .where(eq(users.id, Number(userIdStr)))
    .limit(1);

  if (!user || !user.enabled) {
    await redis.del(`mt:sess:${sessionId}`);
    throw new AppError(401, '账号不可用');
  }

  c.set('user', {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    points: user.points,
  });
  await next();
};

/** 校验当前登录用户是否为管理员 */
export const requireAdmin: MiddlewareHandler<AuthEnv> = async (c, next) => {
  const user = c.get('user');
  if (user.role !== 'admin') {
    throw new AppError(403, '需要管理员权限');
  }
  await next();
};
