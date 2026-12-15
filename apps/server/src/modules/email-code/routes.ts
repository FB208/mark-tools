import { Hono } from 'hono';
import { sendEmailCodeSchema, verifyEmailCodeSchema } from '@mark-tools/shared';
import { parseBody } from '../../core/errors';
import { apiKeyAuth, type ApiKeyEnv } from '../../core/middleware/api-key-auth';
import { assertHasPoints, deductPerCall, SERVICE_KEYS } from '../points/service';
import { sendEmailCode, verifyEmailCode } from './service';

/** 对外开放邮件验证码 API 路由（/api/v1/email/code） */
export const emailCodeRoutes = new Hono<ApiKeyEnv>();

emailCodeRoutes.use('*', apiKeyAuth);

emailCodeRoutes.post('/send', async (c) => {
  const apiKey = c.get('apiKey');
  const { email } = await parseBody(c, sendEmailCodeSchema);

  await assertHasPoints(apiKey.userId, SERVICE_KEYS.EMAIL_SEND);
  const result = await sendEmailCode(email);
  await deductPerCall(apiKey.userId, SERVICE_KEYS.EMAIL_SEND, `验证码邮件 ${email}`);

  return c.json(result);
});

emailCodeRoutes.post('/verify', async (c) => {
  const { email, code } = await parseBody(c, verifyEmailCodeSchema);
  const valid = await verifyEmailCode(email, code);
  return c.json({ valid });
});
