import { z } from 'zod';

/** 对外发送邮箱验证码入参校验 */
export const sendEmailCodeSchema = z.object({
  email: z.string().trim().email('请输入有效邮箱'),
});

/** 对外核验邮箱验证码入参校验 */
export const verifyEmailCodeSchema = z.object({
  email: z.string().trim().email('请输入有效邮箱'),
  code: z.string().trim().length(6, '验证码为 6 位数字'),
});

export type SendEmailCodeInput = z.infer<typeof sendEmailCodeSchema>;
export type VerifyEmailCodeInput = z.infer<typeof verifyEmailCodeSchema>;
