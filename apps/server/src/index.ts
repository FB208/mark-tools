import { serve } from '@hono/node-server';
import { env } from './env';
import { createApp } from './app';
import { initDatabase } from './core/migrate';
import { ensureInitialAdmin } from './modules/auth/bootstrap';
import { ensureDefaultServiceCosts } from './modules/points/service';
import { startBwgMonitorScheduler } from './modules/bwg/service';

/** 服务启动入口 */
async function main(): Promise<void> {
  await initDatabase();
  await ensureInitialAdmin();
  await ensureDefaultServiceCosts();
  startBwgMonitorScheduler();

  const app = createApp();
  serve({ fetch: app.fetch, port: env.PORT }, (info) => {
    console.log(`Mark Tools running at http://0.0.0.0:${info.port}`);
  });
}

void main();
