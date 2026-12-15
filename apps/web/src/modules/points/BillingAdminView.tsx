import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  formatServiceCost,
  type AiTokenPricing,
  type PerCallPricing,
  type ServiceCostItem,
  type ServicePricing,
} from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { useServiceCosts } from '@/lib/use-points';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/toast';

/** 单条服务计费编辑行（按 billingType 渲染不同输入表单） */
function ServiceCostRow({ item, idx }: { item: ServiceCostItem; idx: number }) {
  const [cost, setCost] = useState(
    item.billingType === 'per_call' ? String((item.pricing as PerCallPricing).cost) : '0',
  );
  const [unitSize, setUnitSize] = useState<1000 | 1000000>(
    item.billingType === 'ai_token' ? (item.pricing as AiTokenPricing).unitSize : 1000000,
  );
  const [inputCost, setInputCost] = useState(
    item.billingType === 'ai_token' ? String((item.pricing as AiTokenPricing).inputCost) : '0',
  );
  const [cacheCost, setCacheCost] = useState(
    item.billingType === 'ai_token' ? String((item.pricing as AiTokenPricing).cacheCost) : '0',
  );
  const [outputCost, setOutputCost] = useState(
    item.billingType === 'ai_token' ? String((item.pricing as AiTokenPricing).outputCost) : '0',
  );

  useEffect(() => {
    if (item.billingType === 'per_call') {
      setCost(String((item.pricing as PerCallPricing).cost));
    } else {
      const p = item.pricing as AiTokenPricing;
      setUnitSize(p.unitSize);
      setInputCost(String(p.inputCost));
      setCacheCost(String(p.cacheCost));
      setOutputCost(String(p.outputCost));
    }
  }, [item]);

  const saveMutation = useMutation({
    mutationFn: (pricing: ServicePricing) =>
      apiRequest<{ item: ServiceCostItem }>(`/api/admin/points/costs/${item.serviceKey}`, {
        method: 'PATCH',
        body: JSON.stringify({
          billingType: item.billingType,
          pricing,
        }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['points', 'costs'] });
      showToast(`已更新「${item.name}」计费`);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const handleSave = () => {
    if (item.billingType === 'per_call') {
      const parsed = Number.parseInt(cost, 10);
      if (Number.isNaN(parsed) || parsed < 0) {
        showToast('请输入非负整数');
        return;
      }
      saveMutation.mutate({ cost: parsed });
      return;
    }

    const inVal = Number.parseInt(inputCost, 10);
    const cacheVal = Number.parseInt(cacheCost, 10);
    const outVal = Number.parseInt(outputCost, 10);
    if ([inVal, cacheVal, outVal].some((n) => Number.isNaN(n) || n < 0)) {
      showToast('各项单价必须为非负整数');
      return;
    }
    saveMutation.mutate({
      unitSize,
      inputCost: inVal,
      cacheCost: cacheVal,
      outputCost: outVal,
    });
  };

  return (
    <div
      style={{ ['--i' as string]: idx }}
      className="stagger-item px-5 py-4 space-y-3 hover:bg-[#f9faf9] transition-colors"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-[#0e1913]">{item.name}</span>
            <span className="text-xs px-2 py-0.5 rounded-md bg-[#eff1ef] text-[#505e56]">
              {item.billingType === 'per_call' ? '按次' : 'AI Token'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#707e76]">
            <span className="font-mono">{item.serviceKey}</span>
            <span>·</span>
            <span>当前 {formatServiceCost(item)}</span>
          </div>
        </div>

        {item.billingType === 'per_call' && (
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              step={1}
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              className="w-24 h-8 text-xs font-mono text-right"
            />
            <span className="text-xs text-[#707e76]">点/次</span>
            <Button size="sm" disabled={saveMutation.isPending} onClick={handleSave}>
              保存
            </Button>
          </div>
        )}
      </div>

      {item.billingType === 'ai_token' && (
        <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <div className="space-y-1">
              <div className="text-[11px] text-[#707e76]">计费单位</div>
              <div className="inline-flex bg-[#eff1ef] p-0.5 rounded-lg text-xs">
                {([1000, 1000000] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnitSize(u)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                      unitSize === u ? 'bg-white text-[#0e1913] shadow-xs font-medium' : 'text-[#505e56]'
                    }`}
                  >
                    {u === 1000000 ? '1M Token' : '1K Token'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-[#707e76]">输入</div>
              <Input
                type="number"
                min={0}
                step={1}
                value={inputCost}
                onChange={(e) => setInputCost(e.target.value)}
                className="w-24 h-8 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-[#707e76]">缓存</div>
              <Input
                type="number"
                min={0}
                step={1}
                value={cacheCost}
                onChange={(e) => setCacheCost(e.target.value)}
                className="w-24 h-8 text-xs font-mono"
              />
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-[#707e76]">输出</div>
              <Input
                type="number"
                min={0}
                step={1}
                value={outputCost}
                onChange={(e) => setOutputCost(e.target.value)}
                className="w-24 h-8 text-xs font-mono"
              />
            </div>
          </div>

          <Button size="sm" disabled={saveMutation.isPending} onClick={handleSave}>
            保存
          </Button>
        </div>
      )}
    </div>
  );
}

/** 管理员计费管理视图 */
export function BillingAdminView() {
  const { items, isLoading } = useServiceCosts();

  return (
    <main className="max-w-4xl w-full mx-auto px-6 pt-4 pb-12 space-y-5">
      <div className="flex items-baseline gap-2.5">
        <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">计费管理</h2>
        <span className="text-xs text-[#707e76]">{items.length} 项服务</span>
      </div>

      <div className="mt-surface rounded-2xl overflow-hidden divide-y divide-[#0e1913]/[0.06]">
        {isLoading && <div className="p-8 text-center text-xs text-[#707e76]">加载中...</div>}

        {items.map((item, idx) => (
          <ServiceCostRow key={item.serviceKey} item={item} idx={idx} />
        ))}
      </div>
    </main>
  );
}
