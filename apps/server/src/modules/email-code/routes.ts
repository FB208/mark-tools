import { Hono } from 'hono';
import { sendEmailCodeSchema, verifyEmailCodeSchema } from '@mark-tools/shared';
import { parseBody } from '../../core/errors';
import { apiKeyAuth, type ApiKeyEnv } from '../../core/middleware/api-key-auth';
import { sendEmailCode, verifyEmailCode } from './service';

/** 对外开放邮件验证码 API 路由（/api/v1/email/code） */
export const emailCodeRoutes = new Hono<ApiKeyEnv>();

emailCodeRoutes.use('*', apiKeyAuth);

emailCodeRoutes.post('/send', async (c) => {
  const { email } = await parseBody(c, sendEmailCodeSchema);
  const result = await sendEmailCode(email);
  return c.json(result);
});

emailCodeRoutes.post('/verify', async (c) => {
  const { email, code } = await parseBody(c, verifyEmailCodeSchema);
  const valid = await verifyEmailCode(email, code);
  return c.json({ valid });
});
