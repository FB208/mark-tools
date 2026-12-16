import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  AI_REASONING_EFFORTS,
  formatAiTokenPricing,
  formatServiceCost,
  type AiModelItem,
  type AiReasoningEffort,
  type AiTokenPricing,
  type PerCallPricing,
  type ServiceCostItem,
  type UpdateServiceCostInput,
} from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { useAiModels, useServiceCosts } from '@/lib/use-points';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/toast';

/** 单条服务计费与 AI 配置编辑行（按次填点数，AI 服务选模型 + 思考强度 + 倍率） */
function ServiceCostRow({
  item,
  idx,
  models,
}: {
  item: ServiceCostItem;
  idx: number;
  models: AiModelItem[];
}) {
  const [cost, setCost] = useState(
    item.billingType === 'per_call' ? String((item.pricing as PerCallPricing).cost) : '0',
  );
  const [model, setModel] = useState(item.model ?? '');
  const [reasoningEffort, setReasoningEffort] = useState<AiReasoningEffort | ''>(
    item.reasoningEffort ?? '',
  );
  const [multiplierInput, setMultiplierInput] = useState(String(item.priceMultiplier ?? 1));

  useEffect(() => {
    if (item.billingType === 'per_call') {
      setCost(String((item.pricing as PerCallPricing).cost));
    } else {
      setModel(item.model ?? '');
      setReasoningEffort(item.reasoningEffort ?? '');
      setMultiplierInput(String(item.priceMultiplier ?? 1));
    }
  }, [item]);

  const saveMutation = useMutation({
    mutationFn: (payload: UpdateServiceCostInput) =>
      apiRequest<{ item: ServiceCostItem }>(`/api/admin/points/costs/${item.serviceKey}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['points', 'costs'] });
      showToast(`已更新「${item.name}」配置`);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const selectedModel = models.find((m) => m.model === model);
  const parsedMultiplier = Number(multiplierInput);
  const previewPricing: AiTokenPricing | null =
    item.billingType === 'ai_token'
      ? (selectedModel?.pricing ?? (item.pricing as AiTokenPricing))
      : null;

  /** 校验并保存计费配置 */
  const handleSave = () => {
    if (item.billingType === 'per_call') {
      const parsed = Number.parseInt(cost, 10);
      if (Number.isNaN(parsed) || parsed < 0) {
        showToast('请输入非负整数');
        return;
      }
      saveMutation.mutate({ billingType: 'per_call', pricing: { cost: parsed } });
      return;
    }

    if (!model) {
      showToast('请选择模型');
      return;
    }

    if (
      !Number.isFinite(parsedMultiplier) ||
      parsedMultiplier < 0 ||
      parsedMultiplier > 1000 ||
      Math.abs(parsedMultiplier * 100 - Math.round(parsedMultiplier * 100)) >= 1e-6
    ) {
      showToast('倍率需为 0~1000，最多两位小数');
      return;
    }

    saveMutation.mutate({
      billingType: 'ai_token',
      model,
      reasoningEffort: reasoningEffort || null,
      priceMultiplier: Math.round(parsedMultiplier * 100) / 100,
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
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#707e76]">
            <span className="font-mono">{item.serviceKey}</span>
            {item.billingType === 'ai_token' && item.model && (
              <>
                <span>·</span>
                <span className="font-mono text-[#0e1913]">
                  {item.model}
                  {item.reasoningEffort ? ` (${item.reasoningEffort})` : ''}
                  {item.priceMultiplier !== 1 ? ` ×${item.priceMultiplier}` : ''}
                </span>
              </>
            )}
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
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <div className="text-[11px] text-[#707e76]">模型</div>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="h-8 min-w-44 px-2.5 rounded-lg border border-[#0e1913]/12 bg-white text-xs text-[#0e1913] focus:outline-none focus:border-[#0d6637]"
                >
                  {!selectedModel && model && <option value={model}>{model}</option>}
                  {models.map((m) => (
                    <option key={m.model} value={m.model}>
                      {m.name} ({m.model})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-[#707e76]">思考强度</div>
                <select
                  value={reasoningEffort}
                  onChange={(e) => setReasoningEffort(e.target.value as AiReasoningEffort | '')}
                  className="h-8 px-2.5 rounded-lg border border-[#0e1913]/12 bg-white text-xs text-[#0e1913] focus:outline-none focus:border-[#0d6637]"
                >
                  <option value="">默认</option>
                  {AI_REASONING_EFFORTS.map((effort) => (
                    <option key={effort} value={effort}>
                      {effort}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-[#707e76]">倍率</div>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min={0}
                    max={1000}
                    step="0.01"
                    value={multiplierInput}
                    onChange={(e) => setMultiplierInput(e.target.value)}
                    className="w-24 h-8 text-xs font-mono text-right"
                  />
                  <span className="text-xs text-[#707e76]">倍</span>
                </div>
              </div>
            </div>

            <Button size="sm" disabled={saveMutation.isPending} onClick={handleSave}>
              保存
            </Button>
          </div>

          {previewPricing && Number.isFinite(parsedMultiplier) && parsedMultiplier >= 0 && (
            <div className="text-[11px] text-[#707e76]">
              折算单价：{formatAiTokenPricing(previewPricing, parsedMultiplier)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** 管理员计费管理视图 */
export function BillingAdminView() {
  const { items, isLoading } = useServiceCosts();
  const { items: models } = useAiModels();

  return (
    <section className="space-y-3">
      <div className="text-xs text-[#707e76]">共 {items.length} 项服务</div>

      <div className="mt-surface rounded-2xl overflow-hidden divide-y divide-[#0e1913]/[0.06]">
        {isLoading && <div className="p-8 text-center text-xs text-[#707e76]">加载中...</div>}

        {items.map((item, idx) => (
          <ServiceCostRow key={item.serviceKey} item={item} idx={idx} models={models} />
        ))}
      </div>
    </section>
  );
}
