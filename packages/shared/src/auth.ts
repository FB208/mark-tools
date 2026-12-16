import { z } from 'zod';

/** 发送登录/注册邮箱验证码入参校验 */
export const sendAuthCodeSchema = z.object({
  email: z.string().trim().email('请输入有效邮箱'),
});

/** 账号注册入参校验 */
export const registerSchema = z.object({
  username: z.string().trim().min(2, '用户名至少 2 位').max(32, '用户名最多 32 位'),
  email: z.string().trim().email('请输入有效邮箱'),
  password: z.string().min(6, '密码至少 6 位').max(64, '密码最多 64 位'),
  code: z.string().trim().length(6, '验证码为 6 位数字'),
});

/** 账号密码登录入参校验 */
export const loginPasswordSchema = z.object({
  account: z.string().trim().min(1, '请输入用户名或邮箱'),
  password: z.string().min(1, '请输入密码'),
});

/** 邮箱验证码登录入参校验 */
export const loginEmailSchema = z.object({
  email: z.string().trim().email('请输入有效邮箱'),
  code: z.string().trim().length(6, '验证码为 6 位数字'),
});

/** 修改密码入参校验（通过当前账号邮箱验证码校验） */
export const changePasswordSchema = z.object({
  code: z.string().trim().length(6, '验证码为 6 位数字'),
  newPassword: z.string().min(1, '请输入新密码'),
});

export type SendAuthCodeInput = z.infer<typeof sendAuthCodeSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginPasswordInput = z.infer<typeof loginPasswordSchema>;
export type LoginEmailInput = z.infer<typeof loginEmailSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
