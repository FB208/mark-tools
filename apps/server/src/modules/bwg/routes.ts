import { and, desc, eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { createBwgServerSchema, updateBwgServerSchema } from '@mark-tools/shared';
import { db } from '../../core/db';
import { AppError, parseBody } from '../../core/errors';
import { sessionAuth, type AuthEnv } from '../../core/middleware/session-auth';
import { bwgServers } from './schema';
import { fetchBwgUsageWithBilling, syncBwgServer, toBwgServerItem } from './service';

const MANUAL_SYNC_COOLDOWN_MS = 60 * 1000;

/** 搬瓦工流量监控路由（/api/bwg） */
export const bwgRoutes = new Hono<AuthEnv>();

bwgRoutes.use('*', sessionAuth);

bwgRoutes.get('/servers', async (c) => {
  const user = c.get('user');
  const rows = await db
    .select()
    .from(bwgServers)
    .where(eq(bwgServers.userId, user.id))
    .orderBy(desc(bwgServers.createdAt));

  return c.json({ items: rows.map(toBwgServerItem) });
});

bwgRoutes.post('/servers', async (c) => {
  const user = c.get('user');
  const { name, veid, apiKey } = await parseBody(c, createBwgServerSchema);

  // 先验证凭证是否可用，避免写入无效配置
  const usage = await fetchBwgUsageWithBilling(user.id, veid, apiKey, name);

  const [inserted] = await db
    .insert(bwgServers)
    .values({
      userId: user.id,
      name,
      veid,
      apiKey,
    })
    .$returningId();

  const item = await syncBwgServer(inserted.id, usage);
  return c.json({ item }, 201);
});

bwgRoutes.patch('/servers/:id', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));
  const { name, veid, apiKey } = await parseBody(c, updateBwgServerSchema);

  const [target] = await db
    .select()
    .from(bwgServers)
    .where(and(eq(bwgServers.id, id), eq(bwgServers.userId, user.id)))
    .limit(1);

  if (!target) {
    throw new AppError(404, '服务器配置不存在');
  }

  const nextApiKey = apiKey || target.apiKey;
  const usage = await fetchBwgUsageWithBilling(user.id, veid, nextApiKey, name);

  const veidChanged = target.veid !== veid;
  await db
    .update(bwgServers)
    .set({
      name,
      veid,
      apiKey: nextApiKey,
      ...(veidChanged ? { notifiedThreshold: 0, nextResetTs: null } : {}),
    })
    .where(eq(bwgServers.id, target.id));

  const item = await syncBwgServer(target.id, usage);
  return c.json({ item });
});

bwgRoutes.delete('/servers/:id', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));

  const [target] = await db
    .select({ id: bwgServers.id })
    .from(bwgServers)
    .where(and(eq(bwgServers.id, id), eq(bwgServers.userId, user.id)))
    .limit(1);

  if (!target) {
    throw new AppError(404, '服务器配置不存在');
  }

  await db.delete(bwgServers).where(eq(bwgServers.id, target.id));
  return c.json({ ok: true });
});

bwgRoutes.post('/servers/:id/sync', async (c) => {
  const user = c.get('user');
  const id = Number(c.req.param('id'));

  const [target] = await db
    .select({ id: bwgServers.id, lastSyncedAt: bwgServers.lastSyncedAt })
    .from(bwgServers)
    .where(and(eq(bwgServers.id, id), eq(bwgServers.userId, user.id)))
    .limit(1);

  if (!target) {
    throw new AppError(404, '服务器配置不存在');
  }

  if (target.lastSyncedAt && Date.now() - target.lastSyncedAt.getTime() < MANUAL_SYNC_COOLDOWN_MS) {
    throw new AppError(429, '同步过于频繁，请 60 秒后再试');
  }

  const item = await syncBwgServer(target.id);
  return c.json({ item });
});

bwgRoutes.post('/servers/sync-all', async (c) => {
  const user = c.get('user');
  const rows = await db
    .select()
    .from(bwgServers)
    .where(eq(bwgServers.userId, user.id))
    .orderBy(desc(bwgServers.createdAt));

  const now = Date.now();
  const items = [];
  for (const row of rows) {
    if (row.lastSyncedAt && now - row.lastSyncedAt.getTime() < MANUAL_SYNC_COOLDOWN_MS) {
      items.push(toBwgServerItem(row));
      continue;
    }
    try {
      items.push(await syncBwgServer(row.id));
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 250) : '同步失败';
      await db
        .update(bwgServers)
        .set({ lastError: message, lastSyncedAt: new Date() })
        .where(eq(bwgServers.id, row.id));
      items.push(toBwgServerItem({ ...row, lastError: message, lastSyncedAt: new Date() }));
    }
  }

  return c.json({ items });
});
