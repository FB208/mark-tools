import { randomInt } from 'node:crypto';
import { redis } from '../../core/redis';
import { sendMail } from '../../core/mailer';
import { AppError } from '../../core/errors';

const CODE_TTL_SECONDS = 300;
const COOLDOWN_SECONDS = 60;

/** 生成 6 位数字验证码、写入 Redis 并通过 Gmail 发送 */
export async function sendEmailCode(email: string): Promise<{ sent: true; expiresIn: number }> {
  const normalized = email.toLowerCase();
  const cooldownKey = `mt:ecode:cd:${normalized}`;

  const acquired = await redis.set(cooldownKey, '1', 'EX', COOLDOWN_SECONDS, 'NX');
  if (!acquired) {
    throw new AppError(429, '发送过于频繁，请 60 秒后再试');
  }

  const code = String(randomInt(100000, 1000000));
  const codeKey = `mt:ecode:${normalized}`;
  await redis.set(codeKey, code, 'EX', CODE_TTL_SECONDS);

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;max-width:420px;margin:0 auto;padding:24px;background:#f4f5f4;border-radius:16px;color:#0e1913;">
      <div style="background:#ffffff;border-radius:12px;padding:24px;border:1px solid rgba(14,25,19,0.08);">
        <div style="font-size:14px;font-weight:600;margin-bottom:12px;">Mark Tools 验证码</div>
        <div style="font-size:32px;font-weight:700;letter-spacing:6px;color:#0d6637;font-family:monospace;margin:16px 0;">${code}</div>
        <div style="font-size:12px;color:#707e76;">验证码 5 分钟内有效，请勿泄露给他人。</div>
      </div>
    </div>
  `;

  await sendMail(normalized, `验证码：${code}`, html);
  return { sent: true, expiresIn: CODE_TTL_SECONDS };
}

/** 核验邮箱验证码，核验通过后立即销毁（一次性有效） */
export async function verifyEmailCode(email: string, code: string): Promise<boolean> {
  const codeKey = `mt:ecode:${email.toLowerCase()}`;
  const stored = await redis.get(codeKey);
  if (!stored || stored !== code) {
    return false;
  }
  await redis.del(codeKey);
  return true;
}
