import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { humanizeRequestSchema, type HumanizeStreamEvent } from '@mark-tools/shared';
import { AppError, parseBody } from '../../core/errors';
import { apiKeyAuth, type ApiKeyEnv } from '../../core/middleware/api-key-auth';
import { sessionAuth, type AuthEnv } from '../../core/middleware/session-auth';
import { humanizeText, streamHumanizeText } from './service';

/** 工作台去 AI 味儿流式路由（/api/humanize） */
export const humanizeWebRoutes = new Hono<AuthEnv>();

humanizeWebRoutes.use('*', sessionAuth);

humanizeWebRoutes.post('/stream', async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, humanizeRequestSchema);

  return streamSSE(c, async (stream) => {
    const abortController = new AbortController();
    stream.onAbort(() => abortController.abort());

    const push = async (event: HumanizeStreamEvent) => {
      await stream.writeSSE({ data: JSON.stringify(event) });
    };

    try {
      for await (const event of streamHumanizeText({
        userId: user.id,
        text: body.text,
        style: body.style ?? 'natural',
        requirement: body.requirement || undefined,
        remark: '去AI味儿',
        signal: abortController.signal,
      })) {
        if (event.type === 'delta') {
          await push({ type: 'delta', text: event.text });
        } else if (event.type === 'done') {
          await push({
            type: 'done',
            result: {
              text: event.result.text,
              model: event.result.model,
              usage: event.result.usage,
              pointsCost: event.result.pointsCost,
            },
          });
        }
      }
    } catch (err) {
      if (abortController.signal.aborted) return;
      const message =
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : '改写请求失败';
      await push({ type: 'error', message });
    }
  });
});

/** 对外开放去 AI 味儿 API 路由（/api/v1/humanize） */
export const humanizeApiRoutes = new Hono<ApiKeyEnv>();

humanizeApiRoutes.use('*', apiKeyAuth);

humanizeApiRoutes.post('/', async (c) => {
  const apiKey = c.get('apiKey');
  const body = await parseBody(c, humanizeRequestSchema);

  const result = await humanizeText({
    userId: apiKey.userId,
    text: body.text,
    style: body.style ?? 'natural',
    requirement: body.requirement || undefined,
    remark: '去AI味儿 [API]',
    signal: c.req.raw.signal,
  });

  return c.json(result);
});
