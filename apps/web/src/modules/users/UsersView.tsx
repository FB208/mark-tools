import { useMutation, useQuery } from '@tanstack/react-query';
import type { UserInfo, UserRole } from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { showToast } from '@/components/toast';

/** 管理员用户管理视图 */
export function UsersView({ currentUserId }: { currentUserId: number }) {
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => apiRequest<{ items: UserInfo[] }>('/api/admin/users'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: { role?: UserRole; enabled?: boolean } }) =>
      apiRequest(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      showToast('已更新');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const items = data?.items ?? [];

  return (
    <main className="max-w-4xl w-full mx-auto px-6 pt-4 pb-12 space-y-5">
      <div className="flex items-baseline gap-2.5">
        <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">用户管理</h2>
        <span className="text-xs text-[#707e76]">{items.length} 位用户</span>
      </div>

      <div className="mt-surface rounded-2xl overflow-hidden divide-y divide-[#0e1913]/[0.06]">
        {isLoading && <div className="p-8 text-center text-xs text-[#707e76]">加载中...</div>}

        {items.map((u, idx) => (
          <div
            key={u.id}
            style={{ ['--i' as string]: idx }}
            className="stagger-item px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#f9faf9] transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#e8ece9] text-[#0e1913] text-xs font-semibold flex items-center justify-center uppercase">
                {u.username[0]}
              </span>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#0e1913]">{u.username}</span>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-md ${
                      u.role === 'admin' ? 'bg-[#e3eae4] text-[#0d6637]' : 'bg-[#eff1ef] text-[#505e56]'
                    }`}
                  >
                    {u.role === 'admin' ? '管理员' : '普通用户'}
                  </span>
                </div>
                <div className="text-xs text-[#707e76]">{u.email}</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="subtle"
                size="sm"
                onClick={() =>
                  updateMutation.mutate({
                    id: u.id,
                    patch: { role: u.role === 'admin' ? 'user' : 'admin' },
                  })
                }
              >
                {u.role === 'admin' ? '设为普通用户' : '设为管理员'}
              </Button>
              <Switch
                checked={u.enabled}
                disabled={u.id === currentUserId}
                ariaLabel="启停用户"
                onChange={(enabled) => updateMutation.mutate({ id: u.id, patch: { enabled } })}
              />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
