import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Check, Copy, Plus } from 'lucide-react';
import type { ApiKeyItem, CreateApiKeyResponse } from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { copyText } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { showToast } from '@/components/toast';

/** API Key 管理视图 */
export function ApiKeysView() {
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedRowId, setCopiedRowId] = useState<number | null>(null);
  const [leavingId, setLeavingId] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['api-keys'],
    queryFn: () => apiRequest<{ items: ApiKeyItem[] }>('/api/keys'),
  });

  const createMutation = useMutation({
    mutationFn: (name: string) =>
      apiRequest<CreateApiKeyResponse>('/api/keys', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: (res) => {
      setCreatedKey(res.key);
      setNewName('');
      void queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      showToast('密钥已创建');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiRequest(`/api/keys/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setLeavingId(null);
      void queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      showToast('已删除密钥');
    },
    onError: (err: Error) => {
      setLeavingId(null);
      showToast(err.message);
    },
  });

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || createMutation.isPending) return;
    createMutation.mutate(newName.trim());
  };

  const handleCopyPlain = async () => {
    if (!createdKey) return;
    await copyText(createdKey);
    setCopiedKey(true);
    showToast('已复制到剪贴板');
    setTimeout(() => setCopiedKey(false), 1500);
  };

  /** 复制列表中的完整 API Key */
  const handleCopyRow = async (item: ApiKeyItem) => {
    if (!item.key) return;
    await copyText(item.key);
    setCopiedRowId(item.id);
    showToast('已复制到剪贴板');
    setTimeout(() => {
      setCopiedRowId((prev) => (prev === item.id ? null : prev));
    }, 1500);
  };

  const handleDelete = (id: number) => {
    setLeavingId(id);
    setTimeout(() => deleteMutation.mutate(id), 180);
  };

  const items = data?.items ?? [];

  return (
    <main className="max-w-4xl w-full mx-auto px-6 pt-4 pb-12 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">API Key</h2>
          <span className="text-xs text-[#707e76]">{items.length} 个密钥</span>
        </div>
        <Button
          size="sm"
          className="h-9 px-4"
          onClick={() => {
            setCreatedKey(null);
            setCreateOpen(true);
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>新建密钥</span>
        </Button>
      </div>

      <div className="mt-surface rounded-2xl overflow-hidden divide-y divide-[#0e1913]/[0.06]">
        {isLoading && <div className="p-8 text-center text-xs text-[#707e76]">加载中...</div>}

        {!isLoading && items.length === 0 && (
          <div className="p-8 text-center text-xs text-[#707e76]">暂无密钥</div>
        )}

        {items.map((k, idx) => (
          <div
            key={k.id}
            style={{ ['--i' as string]: idx }}
            className={`stagger-item px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-[#f9faf9] transition-all duration-200 ${
              leavingId === k.id ? 'opacity-0 translate-x-3 scale-[0.98]' : ''
            }`}
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold text-[#0e1913]">{k.name}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-md transition-colors ${
                    k.enabled ? 'bg-[#e3eae4] text-[#0d6637]' : 'bg-[#eff1ef] text-[#707e76]'
                  }`}
                >
                  {k.enabled ? '启用' : '已停用'}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-[#707e76]">
                <span className="font-mono text-[#505e56]">{k.keyPrefix}</span>
                <span>·</span>
                <span>{k.lastUsedAt ? `最近使用 ${new Date(k.lastUsedAt).toLocaleString('zh-CN')}` : '尚未使用'}</span>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {k.key && (
                <Button variant="subtle" size="sm" onClick={() => handleCopyRow(k)}>
                  {copiedRowId === k.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0d6637]" />
                      <span>已复制</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>复制</span>
                    </>
                  )}
                </Button>
              )}
              <Switch
                checked={k.enabled}
                ariaLabel="启停密钥"
                onChange={(enabled) => toggleMutation.mutate({ id: k.id, enabled })}
              />
              <Button variant="danger" size="sm" onClick={() => handleDelete(k.id)}>
                删除
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog
        open={createOpen}
        title={createdKey ? '保存密钥' : '新建 API Key'}
        onClose={() => {
          setCreateOpen(false);
          setCreatedKey(null);
        }}
      >
        {createdKey ? (
          <div className="space-y-4">
            <div className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-xs text-[#0e1913] break-all select-all">
              {createdKey}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="subtle" size="sm" onClick={handleCopyPlain}>
                {copiedKey ? <Check className="w-3.5 h-3.5 text-[#0d6637]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedKey ? '已复制' : '复制密钥'}</span>
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setCreateOpen(false);
                  setCreatedKey(null);
                }}
              >
                完成
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <Input
              autoFocus
              placeholder="名称，例如：个人博客"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="subtle" size="sm" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" size="sm" disabled={createMutation.isPending}>
                创建
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </main>
  );
}
