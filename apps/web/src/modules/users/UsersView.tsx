import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Coins } from 'lucide-react';
import type { UserInfo, UserRole } from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { showToast } from '@/components/toast';

/** 管理员用户管理视图 */
export function UsersView({ currentUserId }: { currentUserId: number }) {
  const [adjustTarget, setAdjustTarget] = useState<UserInfo | null>(null);
  const [deltaInput, setDeltaInput] = useState('100');
  const [remark, setRemark] = useState('');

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

  const adjustMutation = useMutation({
    mutationFn: ({ id, delta, note }: { id: number; delta: number; note?: string }) =>
      apiRequest<{ points: number }>(`/api/admin/points/users/${id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({ delta, remark: note || undefined }),
      }),
    onSuccess: () => {
      setAdjustTarget(null);
      setRemark('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      void queryClient.invalidateQueries({ queryKey: ['points', 'logs'] });
      showToast('点数已更新');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const openAdjust = (user: UserInfo) => {
    setAdjustTarget(user);
    setDeltaInput('100');
    setRemark('');
  };

  const handleAdjustSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || adjustMutation.isPending) return;
    const delta = Number.parseInt(deltaInput, 10);
    if (Number.isNaN(delta) || delta === 0) {
      showToast('请输入非零整数');
      return;
    }
    adjustMutation.mutate({ id: adjustTarget.id, delta, note: remark.trim() });
  };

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
                  <span
                    className={`text-xs font-mono px-2 py-0.5 rounded-md ${
                      u.points <= 0 ? 'bg-[#fef2f2] text-[#b83333]' : 'bg-[#eff1ef] text-[#0e1913]'
                    }`}
                  >
                    {u.points} 点
                  </span>
                </div>
                <div className="text-xs text-[#707e76]">{u.email}</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Button variant="subtle" size="sm" onClick={() => openAdjust(u)}>
                <Coins className="w-3.5 h-3.5" />
                <span>调整点数</span>
              </Button>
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

      <Dialog
        open={Boolean(adjustTarget)}
        title={`调整点数 · ${adjustTarget?.username ?? ''}`}
        onClose={() => setAdjustTarget(null)}
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          <div className="flex items-center justify-between text-xs text-[#707e76]">
            <span>当前余额</span>
            <span className="font-mono font-semibold text-[#0e1913]">
              {adjustTarget?.points ?? 0} 点
            </span>
          </div>

          <div className="flex items-center gap-2">
            {[10, 50, 100, 500].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setDeltaInput(String(v))}
                className="mt-btn-subtle h-7 px-2.5 rounded-full text-xs font-mono cursor-pointer"
              >
                +{v}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            <Input
              autoFocus
              type="number"
              step={1}
              placeholder="正数增加，负数扣减"
              className="font-mono"
              value={deltaInput}
              onChange={(e) => setDeltaInput(e.target.value)}
              required
            />
            <Input
              type="text"
              placeholder="备注（可选）"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="subtle" size="sm" onClick={() => setAdjustTarget(null)}>
              取消
            </Button>
            <Button type="submit" size="sm" disabled={adjustMutation.isPending}>
              确认
            </Button>
          </div>
        </form>
      </Dialog>
    </main>
  );
}
