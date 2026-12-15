import { useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Pencil, Plus, RefreshCw } from 'lucide-react';
import type { BwgServerItem, ServiceCostItem } from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { useServiceCosts } from '@/lib/use-points';
import { PricingBadge } from '@/components/PricingBadge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/toast';

/** 格式化流量字节数为易读单位 */
function formatBytes(bytes: number | null): string {
  if (bytes === null) return '-';
  const safe = Math.max(0, bytes);
  if (safe >= 1024 ** 4) return `${(safe / 1024 ** 4).toFixed(2)} TB`;
  if (safe >= 1024 ** 3) return `${(safe / 1024 ** 3).toFixed(2)} GB`;
  return `${(safe / 1024 ** 2).toFixed(1)} MB`;
}

/** 根据流量使用百分比返回进度条颜色 */
function barColorClass(percent: number | null): string {
  if (percent === null) return 'bg-[#c5cfc8]';
  if (percent >= 90) return 'bg-[#dc2626]';
  if (percent >= 60) return 'bg-[#d97706]';
  return 'bg-[#0d6637]';
}

/** 搬瓦工流量监控视图 */
export function BwgView() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BwgServerItem | null>(null);
  const [name, setName] = useState('');
  const [veid, setVeid] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [leavingId, setLeavingId] = useState<number | null>(null);
  const { costMap } = useServiceCosts();
  const pricingItems = ['bwg_api', 'email_send']
    .map((k) => costMap.get(k))
    .filter((v): v is ServiceCostItem => Boolean(v));

  const { data, isLoading } = useQuery({
    queryKey: ['bwg-servers'],
    queryFn: () => apiRequest<{ items: BwgServerItem[] }>('/api/bwg/servers'),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return apiRequest<{ item: BwgServerItem }>(`/api/bwg/servers/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            veid: veid.trim(),
            apiKey: apiKey.trim() || undefined,
          }),
        });
      }
      return apiRequest<{ item: BwgServerItem }>('/api/bwg/servers', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          veid: veid.trim(),
          apiKey: apiKey.trim(),
        }),
      });
    },
    onSuccess: () => {
      setDialogOpen(false);
      setEditing(null);
      void queryClient.invalidateQueries({ queryKey: ['bwg-servers'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      showToast(editing ? '已更新服务器配置' : '已添加服务器');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const syncOneMutation = useMutation({
    mutationFn: (id: number) =>
      apiRequest<{ item: BwgServerItem }>(`/api/bwg/servers/${id}/sync`, { method: 'POST' }),
    onMutate: (id) => setSyncingId(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['bwg-servers'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      showToast('已刷新流量');
    },
    onError: (err: Error) => showToast(err.message),
    onSettled: () => setSyncingId(null),
  });

  const syncAllMutation = useMutation({
    mutationFn: () => apiRequest<{ items: BwgServerItem[] }>('/api/bwg/servers/sync-all', { method: 'POST' }),
    onSuccess: (res) => {
      queryClient.setQueryData(['bwg-servers'], res);
      void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      showToast('已刷新全部服务器');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest(`/api/bwg/servers/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setLeavingId(null);
      void queryClient.invalidateQueries({ queryKey: ['bwg-servers'] });
      showToast('已删除服务器');
    },
    onError: (err: Error) => {
      setLeavingId(null);
      showToast(err.message);
    },
  });

  /** 打开新增弹窗 */
  const openCreate = () => {
    setEditing(null);
    setName('');
    setVeid('');
    setApiKey('');
    setDialogOpen(true);
  };

  /** 打开编辑弹窗 */
  const openEdit = (item: BwgServerItem) => {
    setEditing(item);
    setName(item.name);
    setVeid(item.veid);
    setApiKey('');
    setDialogOpen(true);
  };

  /** 提交新增或编辑表单 */
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saveMutation.isPending) return;
    saveMutation.mutate();
  };

  /** 删除服务器 */
  const handleDelete = (id: number) => {
    setLeavingId(id);
    setTimeout(() => deleteMutation.mutate(id), 180);
  };

  const items = data?.items ?? [];

  return (
    <main className="max-w-4xl w-full mx-auto px-6 pt-4 pb-12 space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">搬瓦工流量</h2>
          <span className="text-xs text-[#707e76]">{items.length} 台服务器</span>
          <PricingBadge items={pricingItems} align="left" />
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <Button
              variant="subtle"
              size="sm"
              className="h-9 px-3.5"
              disabled={syncAllMutation.isPending}
              onClick={() => syncAllMutation.mutate()}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncAllMutation.isPending ? 'animate-spin' : ''}`} />
              <span>刷新全部</span>
            </Button>
          )}
          <Button size="sm" className="h-9 px-4" onClick={openCreate}>
            <Plus className="w-3.5 h-3.5" />
            <span>添加服务器</span>
          </Button>
        </div>
      </div>

      <div className="space-y-3.5">
        {isLoading && (
          <div className="mt-surface rounded-2xl p-8 text-center text-xs text-[#707e76]">加载中...</div>
        )}

        {!isLoading && items.length === 0 && (
          <div className="mt-surface rounded-2xl p-8 text-center text-xs text-[#707e76]">暂无服务器</div>
        )}

        {items.map((item, idx) => {
          const percent = item.usagePercent ?? 0;
          const clampedPercent = Math.min(100, Math.max(0, percent));
          const isSyncing = syncingId === item.id;

          return (
            <div
              key={item.id}
              style={{ ['--i' as string]: idx }}
              className={`stagger-item mt-surface rounded-2xl p-5 space-y-4 transition-all duration-200 ${
                leavingId === item.id ? 'opacity-0 translate-x-3 scale-[0.98]' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[15px] font-semibold text-[#0e1913]">{item.name}</span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-[#eff1ef] text-[#505e56]">
                      ID: {item.veid}
                    </span>
                    {item.notifiedThreshold > 0 && (
                      <span className="text-xs px-2 py-0.5 rounded-md bg-[#fef3c7] text-[#92400e]">
                        已提醒 {item.notifiedThreshold}%
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#707e76]">
                    <span className="font-mono">{item.apiKeyMasked}</span>
                    {item.nextResetAt && (
                      <>
                        <span>·</span>
                        <span>重置 {new Date(item.nextResetAt).toLocaleDateString('zh-CN')}</span>
                      </>
                    )}
                    {item.lastSyncedAt && (
                      <>
                        <span>·</span>
                        <span>同步 {new Date(item.lastSyncedAt).toLocaleString('zh-CN')}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="subtle"
                    size="sm"
                    disabled={isSyncing}
                    onClick={() => syncOneMutation.mutate(item.id)}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>刷新</span>
                  </Button>
                  <Button variant="subtle" size="sm" onClick={() => openEdit(item)}>
                    <Pencil className="w-3.5 h-3.5" />
                    <span>配置</span>
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => handleDelete(item.id)}>
                    删除
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#505e56]">流量使用率</span>
                  <span className="font-mono font-semibold text-[#0e1913]">
                    {item.usagePercent !== null ? `${item.usagePercent.toFixed(1)}%` : '-'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#e8ede9] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barColorClass(item.usagePercent)}`}
                    style={{ width: `${clampedPercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-[#f4f6f4] px-3.5 py-2.5">
                  <div className="text-[11px] text-[#707e76]">总流量</div>
                  <div className="text-sm font-semibold font-mono text-[#0e1913] mt-0.5">
                    {formatBytes(item.totalBytes)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#f4f6f4] px-3.5 py-2.5">
                  <div className="text-[11px] text-[#707e76]">已使用</div>
                  <div className="text-sm font-semibold font-mono text-[#0e1913] mt-0.5">
                    {formatBytes(item.usedBytes)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#f4f6f4] px-3.5 py-2.5">
                  <div className="text-[11px] text-[#707e76]">剩余流量</div>
                  <div className="text-sm font-semibold font-mono text-[#0d6637] mt-0.5">
                    {formatBytes(item.remainingBytes)}
                  </div>
                </div>
              </div>

              {item.lastError && (
                <div className="text-xs text-[#b91c1c] bg-[#fef2f2] rounded-lg px-3 py-2">
                  {item.lastError}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Dialog
        open={dialogOpen}
        title={editing ? '配置服务器' : '添加搬瓦工服务器'}
        onClose={() => {
          setDialogOpen(false);
          setEditing(null);
        }}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#505e56]">服务器名称</label>
            <Input
              autoFocus
              placeholder="例如：洛杉矶 DC6"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#505e56]">服务器 ID（VEID）</label>
            <Input
              placeholder="例如：1234567"
              value={veid}
              onChange={(e) => setVeid(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#505e56]">API Key</label>
            <Input
              type="password"
              placeholder={editing ? '留空则保持原 API Key 不变' : '例如：private_xxxxxxxx'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required={!editing}
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="subtle"
              size="sm"
              onClick={() => {
                setDialogOpen(false);
                setEditing(null);
              }}
            >
              取消
            </Button>
            <Button type="submit" size="sm" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? '验证并保存中...' : '保存'}
            </Button>
          </div>
        </form>
      </Dialog>
    </main>
  );
}
