import { useQuery } from '@tanstack/react-query';
import type { UserInfo } from '@mark-tools/shared';
import { ApiError, apiRequest } from '@/lib/api';

/** 查询当前登录用户信息（未登录时返回 null） */
export function useCurrentUser() {
  return useQuery<UserInfo | null>({
    queryKey: ['auth', 'me'],
    staleTime: 30_000,
    retry: 10,
    retryDelay: 1000,
    queryFn: async () => {
      try {
        const res = await apiRequest<{ user: UserInfo }>('/api/auth/me');
        return res.user;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
  });
}
