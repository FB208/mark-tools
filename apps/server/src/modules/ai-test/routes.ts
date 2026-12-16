import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { aiTestChatSchema, type AiTestStreamEvent } from '@mark-tools/shared';
import { streamAiResponse } from '../../core/ai';
import { randomToken } from '../../core/crypto';
import { AppError, parseBody } from '../../core/errors';
import { requireAdmin, sessionAuth, type AuthEnv } from '../../core/middleware/session-auth';
import { SERVICE_KEYS } from '../points/service';
import {
  currentTimeTool,
  deleteTestSession,
  getTestSessionMessages,
  listTestSessions,
  upsertTestSessionMeta,
} from './service';

/** 管理员 AI 对话测试路由（/api/admin/ai-test） */
export const adminAiTestRoutes = new Hono<AuthEnv>();

adminAiTestRoutes.use('*', sessionAuth, requireAdmin);

adminAiTestRoutes.get('/sessions', async (c) => {
  const user = c.get('user');
  const items = await listTestSessions(user.id);
  return c.json({ items });
});

adminAiTestRoutes.get('/sessions/:sessionId/messages', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('sessionId');
  const items = await getTestSessionMessages(user.id, sessionId);
  return c.json({ items });
});

adminAiTestRoutes.delete('/sessions/:sessionId', async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('sessionId');
  await deleteTestSession(user.id, sessionId);
  return c.json({ ok: true });
});

/** 流式发送对话测试消息（固定 SSE 流式输出） */
adminAiTestRoutes.post('/chat', async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, aiTestChatSchema);
  const sessionId = body.sessionId || randomToken(8);
  const fallbackTitle = body.message.slice(0, 24);

  return streamSSE(c, async (stream) => {
    const abortController = new AbortController();
    stream.onAbort(() => abortController.abort());

    const push = async (event: AiTestStreamEvent) => {
      await stream.writeSSE({ data: JSON.stringify(event) });
    };

    try {
      for await (const event of streamAiResponse({
        userId: user.id,
        serviceKey: SERVICE_KEYS.AI_CHAT_TEST,
        input: body.message,
        instructions: body.instructions || undefined,
        sessionId,
        tools: body.enableTimeTool ? [currentTimeTool] : undefined,
        remark: '对话测试',
        signal: abortController.signal,
      })) {
        if (event.type === 'done') {
          const session = await upsertTestSessionMeta(user.id, sessionId, fallbackTitle);
          await push({ type: 'session', session });
          await push({
            type: 'done',
            result: {
              text: event.result.text,
              model: event.result.model,
              usage: event.result.usage,
              pointsCost: event.result.pointsCost,
            },
          });
        } else {
          await push(event);
        }
      }
    } catch (err) {
      if (abortController.signal.aborted) return;
      const message =
        err instanceof AppError
          ? err.message
          : err instanceof Error
            ? err.message
            : '对话请求失败';
      await push({ type: 'error', message });
    }
  });
});
