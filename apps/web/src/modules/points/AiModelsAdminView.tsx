import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import {
  formatAiTokenPricing,
  type AiModelItem,
  type AiTokenPricing,
  type CreateAiModelInput,
  type UpdateAiModelInput,
} from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { useAiModels } from '@/lib/use-points';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/toast';

type PriceInputMode = 'points' | 'cny' | 'usd';

/** 价格录入模式与点数换算倍率（1 元 = 1000 点，1 美元 = 7 元 = 7000 点） */
const PRICE_MODES: { key: PriceInputMode; label: string; factor: number }[] = [
  { key: 'points', label: '点数', factor: 1 },
  { key: 'cny', label: '人民币 ¥', factor: 1000 },
  { key: 'usd', label: '美元 $', factor: 7000 },
];

const MODE_FACTOR: Record<PriceInputMode, number> = {
  points: 1,
  cny: 1000,
  usd: 7000,
};

/** 将点数按当前模式转换为输入框展示字符串 */
function formatFromPoints(points: number, mode: PriceInputMode): string {
  if (mode === 'points') return String(points);
  const value = points / MODE_FACTOR[mode];
  return String(Number(value.toFixed(6)));
}

/** 将当前模式下的输入字符串折算为非负整数点数（无效返回 null） */
function parseToPoints(raw: string, mode: PriceInputMode): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (mode === 'points') {
    if (!/^\d+$/.test(trimmed)) return null;
    return Number.parseInt(trimmed, 10);
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * MODE_FACTOR[mode]);
}

/** 价格录入模式切换胶囊（点数 / 人民币 / 美元） */
function PriceModeSwitch({
  value,
  onChange,
}: {
  value: PriceInputMode;
  onChange: (next: PriceInputMode) => void;
}) {
  return (
    <div className="inline-flex bg-[#eff1ef] p-0.5 rounded-lg text-xs">
      {PRICE_MODES.map((m) => (
        <button
          key={m.key}
          type="button"
          onClick={() => onChange(m.key)}
          className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
            value === m.key
              ? 'bg-white text-[#0e1913] shadow-xs font-medium'
              : 'text-[#505e56]'
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

/** 单个 AI 模型基础价格编辑行 */
function AiModelRow({ item, idx }: { item: AiModelItem; idx: number }) {
  const [modelId, setModelId] = useState(item.model);
  const [name, setName] = useState(item.name);
  const [mode, setMode] = useState<PriceInputMode>('points');
  const [unitSize, setUnitSize] = useState<1000 | 1000000>(item.pricing.unitSize);
  const [inputCost, setInputCost] = useState(String(item.pricing.inputCost));
  const [cacheCost, setCacheCost] = useState(String(item.pricing.cacheCost));
  const [outputCost, setOutputCost] = useState(String(item.pricing.outputCost));

  useEffect(() => {
    setModelId(item.model);
    setName(item.name);
    setUnitSize(item.pricing.unitSize);
    setInputCost(formatFromPoints(item.pricing.inputCost, mode));
    setCacheCost(formatFromPoints(item.pricing.cacheCost, mode));
    setOutputCost(formatFromPoints(item.pricing.outputCost, mode));
  }, [item]);

  /** 切换录入模式并按当前值实时换算 */
  const handleModeChange = (nextMode: PriceInputMode) => {
    if (nextMode === mode) return;
    const inPts = parseToPoints(inputCost, mode);
    const cachePts = parseToPoints(cacheCost, mode);
    const outPts = parseToPoints(outputCost, mode);
    setMode(nextMode);
    if (inPts !== null) setInputCost(formatFromPoints(inPts, nextMode));
    if (cachePts !== null) setCacheCost(formatFromPoints(cachePts, nextMode));
    if (outPts !== null) setOutputCost(formatFromPoints(outPts, nextMode));
  };

  const saveMutation = useMutation({
    mutationFn: (payload: UpdateAiModelInput) =>
      apiRequest<{ item: AiModelItem }>(`/api/admin/points/models/${encodeURIComponent(item.model)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'points', 'models'] });
      void queryClient.invalidateQueries({ queryKey: ['points', 'costs'] });
      showToast(`已更新模型「${variables.model}」`);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/api/admin/points/models/${encodeURIComponent(item.model)}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'points', 'models'] });
      showToast(`已删除模型「${item.model}」`);
    },
    onError: (err: Error) => showToast(err.message),
  });

  const inPts = parseToPoints(inputCost, mode);
  const cachePts = parseToPoints(cacheCost, mode);
  const outPts = parseToPoints(outputCost, mode);

  /** 保存模型标识、名称与三项单价（统一折算为点数提交） */
  const handleSave = () => {
    const trimmedModel = modelId.trim();
    if (!trimmedModel) {
      showToast('请填写模型标识');
      return;
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      showToast('请填写模型名称');
      return;
    }
    if (inPts === null || cachePts === null || outPts === null) {
      showToast(mode === 'points' ? '各项点数必须为非负整数' : '请输入有效的非负金额');
      return;
    }
    saveMutation.mutate({
      model: trimmedModel,
      name: trimmedName,
      pricing: { unitSize, inputCost: inPts, cacheCost: cachePts, outputCost: outPts },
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
            <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-[#eff1ef] text-[#505e56]">
              {item.model}
            </span>
          </div>
          <div className="text-xs text-[#707e76]">当前 {formatAiTokenPricing(item.pricing)}</div>
        </div>

        <button
          type="button"
          title="删除模型"
          disabled={deleteMutation.isPending}
          onClick={() => deleteMutation.mutate()}
          className="h-8 w-8 rounded-full flex items-center justify-center text-[#707e76] hover:text-[#b83333] hover:bg-[#fef2f2] transition cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-2.5 pt-1">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <div className="text-[11px] text-[#707e76]">模型标识</div>
            <Input
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="w-40 h-8 text-xs font-mono"
            />
          </div>

          <div className="space-y-1">
            <div className="text-[11px] text-[#707e76]">名称</div>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-36 h-8 text-xs"
            />
          </div>

          <div className="space-y-1">
            <div className="text-[11px] text-[#707e76]">计费单位</div>
            <div className="inline-flex bg-[#eff1ef] p-0.5 rounded-lg text-xs">
              {([1000, 1000000] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnitSize(u)}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    unitSize === u
                      ? 'bg-white text-[#0e1913] shadow-xs font-medium'
                      : 'text-[#505e56]'
                  }`}
                >
                  {u === 1000000 ? '1M Token' : '1K Token'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] text-[#707e76]">录入方式</div>
            <PriceModeSwitch value={mode} onChange={handleModeChange} />
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="space-y-1">
              <div className="text-[11px] text-[#707e76]">输入</div>
              <Input
                type="number"
                min={0}
                step={mode === 'points' ? 1 : 'any'}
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
                step={mode === 'points' ? 1 : 'any'}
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
                step={mode === 'points' ? 1 : 'any'}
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

        {mode !== 'points' && inPts !== null && cachePts !== null && outPts !== null && (
          <div className="text-[11px] font-mono text-[#707e76]">
            折算点数：{formatAiTokenPricing({ unitSize, inputCost: inPts, cacheCost: cachePts, outputCost: outPts })}
          </div>
        )}
      </div>
    </div>
  );
}

/** 管理员 AI 模型价格管理视图 */
export function AiModelsAdminView() {
  const { items, isLoading } = useAiModels();
  const [open, setOpen] = useState(false);
  const [model, setModel] = useState('');
  const [name, setName] = useState('');
  const [mode, setMode] = useState<PriceInputMode>('points');
  const [unitSize, setUnitSize] = useState<1000 | 1000000>(1000000);
  const [inputCost, setInputCost] = useState('10');
  const [cacheCost, setCacheCost] = useState('1');
  const [outputCost, setOutputCost] = useState('40');

  const createMutation = useMutation({
    mutationFn: (payload: CreateAiModelInput) =>
      apiRequest<{ item: AiModelItem }>('/api/admin/points/models', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'points', 'models'] });
      showToast('已新增模型');
    },
    onError: (err: Error) => showToast(err.message),
  });

  /** 打开新增模型弹窗并重置表单 */
  const openCreate = () => {
    setModel('');
    setName('');
    setMode('points');
    setUnitSize(1000000);
    setInputCost('10');
    setCacheCost('1');
    setOutputCost('40');
    setOpen(true);
  };

  /** 切换弹窗录入模式并按当前值实时换算 */
  const handleCreateModeChange = (nextMode: PriceInputMode) => {
    if (nextMode === mode) return;
    const inPts = parseToPoints(inputCost, mode);
    const cachePts = parseToPoints(cacheCost, mode);
    const outPts = parseToPoints(outputCost, mode);
    setMode(nextMode);
    if (inPts !== null) setInputCost(formatFromPoints(inPts, nextMode));
    if (cachePts !== null) setCacheCost(formatFromPoints(cachePts, nextMode));
    if (outPts !== null) setOutputCost(formatFromPoints(outPts, nextMode));
  };

  const createInPts = parseToPoints(inputCost, mode);
  const createCachePts = parseToPoints(cacheCost, mode);
  const createOutPts = parseToPoints(outputCost, mode);

  /** 提交新增模型表单（统一折算为点数提交） */
  const handleCreateSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (createMutation.isPending) return;
    if (createInPts === null || createCachePts === null || createOutPts === null) {
      showToast(mode === 'points' ? '各项点数必须为非负整数' : '请输入有效的非负金额');
      return;
    }
    const pricing: AiTokenPricing = {
      unitSize,
      inputCost: createInPts,
      cacheCost: createCachePts,
      outputCost: createOutPts,
    };
    createMutation.mutate({ model: model.trim(), name: name.trim(), pricing });
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs text-[#707e76]">共 {items.length} 个模型</div>
        <Button size="sm" className="h-8 px-3.5" onClick={openCreate}>
          <Plus className="w-3.5 h-3.5" />
          <span>新增模型</span>
        </Button>
      </div>

      <div className="mt-surface rounded-2xl overflow-hidden divide-y divide-[#0e1913]/[0.06]">
        {isLoading && <div className="p-8 text-center text-xs text-[#707e76]">加载中...</div>}
        {!isLoading && items.length === 0 && (
          <div className="p-8 text-center text-xs text-[#707e76]">暂无模型</div>
        )}
        {items.map((item, idx) => (
          <AiModelRow key={item.model} item={item} idx={idx} />
        ))}
      </div>

      <Dialog open={open} title="新增模型" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="space-y-2.5">
            <Input
              autoFocus
              placeholder="模型标识（如 gpt-5.4）"
              className="font-mono"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              required
            />
            <Input
              placeholder="展示名称（如 GPT-5.4）"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-1">
                <div className="text-[11px] text-[#707e76]">计费单位</div>
                <div className="inline-flex bg-[#eff1ef] p-0.5 rounded-lg text-xs">
                  {([1000, 1000000] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUnitSize(u)}
                      className={`px-3 py-1 rounded-md cursor-pointer transition ${
                        unitSize === u
                          ? 'bg-white text-[#0e1913] shadow-xs font-medium'
                          : 'text-[#505e56]'
                      }`}
                    >
                      {u === 1000000 ? '1M Token' : '1K Token'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-[#707e76]">录入方式</div>
                <PriceModeSwitch value={mode} onChange={handleCreateModeChange} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <div className="text-[11px] text-[#707e76]">输入</div>
                <Input
                  type="number"
                  min={0}
                  step={mode === 'points' ? 1 : 'any'}
                  className="font-mono"
                  value={inputCost}
                  onChange={(e) => setInputCost(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] text-[#707e76]">缓存</div>
                <Input
                  type="number"
                  min={0}
                  step={mode === 'points' ? 1 : 'any'}
                  className="font-mono"
                  value={cacheCost}
                  onChange={(e) => setCacheCost(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] text-[#707e76]">输出</div>
                <Input
                  type="number"
                  min={0}
                  step={mode === 'points' ? 1 : 'any'}
                  className="font-mono"
                  value={outputCost}
                  onChange={(e) => setOutputCost(e.target.value)}
                  required
                />
              </div>
            </div>

            {mode !== 'points' &&
              createInPts !== null &&
              createCachePts !== null &&
              createOutPts !== null && (
                <div className="text-[11px] font-mono text-[#707e76]">
                  折算点数：
                  {formatAiTokenPricing({
                    unitSize,
                    inputCost: createInPts,
                    cacheCost: createCachePts,
                    outputCost: createOutPts,
                  })}
                </div>
              )}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="subtle" size="sm" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button type="submit" size="sm" disabled={createMutation.isPending}>
              确认
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
