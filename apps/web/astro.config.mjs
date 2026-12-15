import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

/** 本地开发时将 /app/* 子路由回退到 /app/，与生产环境 Hono 托管行为一致 */
const appSpaFallbackPlugin = {
  name: 'app-spa-fallback',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (req.url && req.url.startsWith('/app/') && !req.url.includes('.')) {
        req.url = '/app/';
      }
      next();
    });
  },
};

export default defineConfig({
  output: 'static',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss(), appSpaFallbackPlugin],
    server: {
      proxy: {
        '/api': 'http://127.0.0.1:3000',
      },
    },
  },
});
