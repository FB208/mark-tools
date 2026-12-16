import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { env } from './env';
import { AppError } from './core/errors';
import { authRoutes } from './modules/auth/routes';
import { emailCodeRoutes } from './modules/email-code/routes';
import { apiKeyRoutes } from './modules/api-keys/routes';
import { adminUserRoutes } from './modules/users/routes';
import { bwgRoutes } from './modules/bwg/routes';
import { adminPointsRoutes, pointsRoutes } from './modules/points/routes';
import { adminAiTestRoutes } from './modules/ai-test/routes';
import { humanizeApiRoutes, humanizeWebRoutes } from './modules/humanize/routes';
import { mcpRoutes } from './modules/mcp/routes';

const currentDir = dirname(fileURLToPath(import.meta.url));

/** 创建并装配 Hono 应用实例（接口 + 静态前端托管） */
export function createApp(): Hono {
  const app = new Hono();

  app.use('*', logger());

  app.onError((err, c) => {
    if (err instanceof AppError) {
      return c.json({ error: err.message }, err.status);
    }
    console.error('[server error]', err);
    return c.json({ error: '服务内部错误' }, 500);
  });

  // 健康检查
  app.get('/api/health', (c) => c.json({ ok: true }));

  // 独立模块挂载（低耦合：删模块只需删除对应目录与下面对应一行）
  app.route('/api/auth', authRoutes);
  app.route('/api/keys', apiKeyRoutes);
  app.route('/api/admin/users', adminUserRoutes);
  app.route('/api/v1/email/code', emailCodeRoutes);
  app.route('/api/bwg', bwgRoutes);
  app.route('/api/points', pointsRoutes);
  app.route('/api/admin/points', adminPointsRoutes);
  app.route('/api/admin/ai-test', adminAiTestRoutes);
  app.route('/api/humanize', humanizeWebRoutes);
  app.route('/api/v1/humanize', humanizeApiRoutes);
  app.route('/api/mcp', mcpRoutes);

  // 未命中的 API 返回统一 404
  app.all('/api/*', (c) => c.json({ error: '接口不存在' }, 404));

  // 托管 Astro 构建产物（单容器模式，无外部 Nginx）
  const webDistDir = env.WEB_DIST_DIR
    ? resolve(env.WEB_DIST_DIR)
    : resolve(currentDir, '../../web/dist');

  if (existsSync(webDistDir)) {
    const staticRoot = relative(process.cwd(), webDistDir) || '.';
    const appSpaEntry = resolve(webDistDir, 'app/index.html');
    const spaHtml = existsSync(appSpaEntry) ? readFileSync(appSpaEntry, 'utf-8') : null;

    app.use('*', serveStatic({ root: staticRoot }));

    if (spaHtml) {
      app.get('/app/*', (c) => c.html(spaHtml));
    }
  }

  return app;
}
