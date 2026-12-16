import { Hono } from 'hono';
import {
  adjustPointsSchema,
  createAiModelSchema,
  updateAiModelSchema,
  updateServiceCostSchema,
} from '@mark-tools/shared';
import { parseBody } from '../../core/errors';
import { requireAdmin, sessionAuth, type AuthEnv } from '../../core/middleware/session-auth';
import {
  adjustUserPoints,
  createAiModel,
  deleteAiModel,
  listAiModels,
  listServiceCosts,
  listUserPointLogs,
  updateAiModel,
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

/** 管理员点数、模型与计费管理路由（/api/admin/points） */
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
  const body = await parseBody(c, updateServiceCostSchema);
  const item = await updateServiceCost(serviceKey, body);
  return c.json({ item });
});

adminPointsRoutes.get('/models', async (c) => {
  const items = await listAiModels();
  return c.json({ items });
});

adminPointsRoutes.post('/models', async (c) => {
  const body = await parseBody(c, createAiModelSchema);
  const item = await createAiModel(body);
  return c.json({ item }, 201);
});

adminPointsRoutes.patch('/models/:model', async (c) => {
  const model = c.req.param('model');
  const body = await parseBody(c, updateAiModelSchema);
  const item = await updateAiModel(model, body);
  return c.json({ item });
});

adminPointsRoutes.delete('/models/:model', async (c) => {
  const model = c.req.param('model');
  await deleteAiModel(model);
  return c.json({ ok: true });
});
