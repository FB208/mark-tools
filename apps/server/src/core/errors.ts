import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ZodSchema } from 'zod';

/** 统一业务错误类，由顶层 app.onError 统一处理返回 */
export class AppError extends Error {
  constructor(
    public readonly status: ContentfulStatusCode,
    message: string,
  ) {
    super(message);
  }
}

/** HTTP 入口单次 JSON 解析与 Zod 参数校验 */
export async function parseBody<T>(c: Context, schema: ZodSchema<T>): Promise<T> {
  const raw = await c.req.json();
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError(400, parsed.error.issues[0]?.message ?? '请求参数错误');
  }
  return parsed.data;
}
