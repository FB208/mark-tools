import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createApiKeySchema, updateApiKeySchema } from '@mark-tools/shared';
import { db } from '../../core/db';
import { randomToken, sha256 } from '../../core/crypto';
import { AppError, parseBody } from '../../core/errors';
import { sessionAuth, type AuthEnv } from '../../core/middleware/session-auth';
import { invalidateApiKeyCache } from '../../core/middleware/api-key-auth';
import { apiKeys } from './schema';

/** API Key 管理路由（/api/keys） */
export const apiKeyRoutes = new Hono<AuthEnv>();

apiKeyRoutes.use('*', sessionAuth);

apiKeyRoutes.get('/', async (c) => {
  const user = c.get('user');
  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      key: apiKeys.keyValue,
      enabled: apiKeys.enabled,
      lastUsedAt: apiKeys.lastUsedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.userId, user.id))
    .orderBy(desc(apiKeys.createdAt));

  return c.json({ items: rows });
});

apiKeyRoutes.post('/', async (c) => {
  const user = c.get('user');
  const { name } = await parseBody(c, createApiKeySchema);

  const rawKey = `mt_${randomToken(20)}`;
  const keyPrefix = `${rawKey.slice(0, 7)}••••${rawKey.slice(-4)}`;
  const keyHash = sha256(rawKey);

  const [inserted] = await db
    .insert(apiKeys)
    .values({
      userId: user.id,
      name,
      keyPrefix,
      keyValue: rawKey,
      keyHash,
      enabled: true,
    })
    .$returningId();

  return c.json(
    {
      key: rawKey,
      item: {
        id: inserted.id,
        name,
        keyPrefix,
        key: rawKey,
        enabled: true,
        lastUsedAt: null,
        createdAt: new Date().toISOString(),
      },
    },
    201,
  );
});

apiKeyRoutes.patch('/:id', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const { enabled } = await parseBody(c, updateApiKeySchema);

  const [target] = await db
    .select({ id: apiKeys.id, keyHash: apiKeys.keyHash })
    .from(apiKeys)
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, user.id)))
    .limit(1);

  if (!target) {
    throw new AppError(404, '密钥不存在');
  }

  await db.update(apiKeys).set({ enabled }).where(eq(apiKeys.id, target.id));
  await invalidateApiKeyCache(target.keyHash);
  return c.json({ ok: true });
});

apiKeyRoutes.delete('/:id', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));

  const [target] = await db
    .select({ id: apiKeys.id, keyHash: apiKeys.keyHash })
    .from(apiKeys)
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, user.id)))
    .limit(1);

  if (!target) {
    throw new AppError(404, '密钥不存在');
  }

  await db.delete(apiKeys).where(eq(apiKeys.id, target.id));
  await invalidateApiKeyCache(target.keyHash);
  return c.json({ ok: true });
});
