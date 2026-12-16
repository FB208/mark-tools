import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, '缺少 DATABASE_URL'),
  REDIS_URL: z.string().min(1, '缺少 REDIS_URL'),
  SMTP_HOST: z.string().default('smtp.gmail.com'),
  SMTP_PORT: z.coerce.number().int().positive().default(465),
  SMTP_USER: z.string().min(1, '缺少 SMTP_USER'),
  SMTP_PASS: z.string().min(1, '缺少 SMTP_PASS'),
  SMTP_FROM: z.string().optional(),
  ADMIN_USERNAME: z.string().optional(),
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(6).optional(),
  WEB_DIST_DIR: z.string().optional(),
  OPENAI_BASE_URL: z
    .string()
    .trim()
    .transform((v) => v || undefined)
    .optional(),
  OPENAI_API_KEY: z
    .string()
    .trim()
    .transform((v) => v || undefined)
    .optional(),
});

/** 启动时单次解析并校验环境变量 */
export const env = envSchema.parse(process.env);
