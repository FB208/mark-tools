import { QueryClient } from '@tanstack/react-query';

/** 前端统一接口错误 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** 统一同源 JSON 请求封装（自动携带 Session Cookie） */
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    ...init,
  });

  const data = (await res.json()) as { error?: string } & T;
  if (!res.ok) {
    throw new ApiError(res.status, data.error ?? '请求失败');
  }
  return data;
}

/** 全局 TanStack Query 客户端 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});
