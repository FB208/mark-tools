import { Hono } from 'hono';
import { adjustPointsSchema, updateServiceCostSchema } from '@mark-tools/shared';
import { parseBody } from '../../core/errors';
import { requireAdmin, sessionAuth, type AuthEnv } from '../../core/middleware/session-auth';
import {
  adjustUserPoints,
  listServiceCosts,
  listUserPointLogs,
  updateServiceCost,
} from './service';

/** 点数与计费公开/用户路由（/api/points） */
export const pointsRoutes = new Hono<AuthEnv>();

pointsRoutes.get('/costs', async (c) => {
  const items = await listServiceCosts();
  return c.json({ items });
});

pointsRoutes.get('/logs', sessionAuth, async (c) => {
  const user = c.get('user');
  const items = await listUserPointLogs(user.id);
  return c.json({ points: user.points, items });
});

/** 管理员点数与计费管理路由（/api/admin/points） */
export const adminPointsRoutes = new Hono<AuthEnv>();

adminPointsRoutes.use('*', sessionAuth, requireAdmin);

adminPointsRoutes.post('/users/:id/adjust', async (c) => {
  const id = Number(c.req.param('id'));
  const { delta, remark } = await parseBody(c, adjustPointsSchema);
  const points = await adjustUserPoints(id, delta, remark);
  return c.json({ points });
});

adminPointsRoutes.patch('/costs/:serviceKey', async (c) => {
  const serviceKey = c.req.param('serviceKey');
  const { billingType, pricing } = await parseBody(c, updateServiceCostSchema);
  const item = await updateServiceCost(serviceKey, billingType, pricing);
  return c.json({ item });
});
