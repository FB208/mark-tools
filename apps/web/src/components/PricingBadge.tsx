import { Coins } from 'lucide-react';
import {
  formatScaledCost,
  type AiTokenPricing,
  type PerCallPricing,
  type ServiceCostItem,
} from '@mark-tools/shared';

interface PricingBadgeProps {
  items: ServiceCostItem[];
  align?: 'left' | 'right';
}

/** 明显的“计费”图标徽章，鼠标悬浮展示详细计费说明（支持按次与 AI 三价） */
export function PricingBadge({ items, align = 'right' }: PricingBadgeProps) {
  if (items.length === 0) return null;

  return (
    <div
      className="relative inline-flex items-center group/price"
      onClick={(e) => e.stopPropagation()}
    >
      <span className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-[#e8f1ec] text-[#0d6637] border border-[#0d6637]/15 text-[11px] font-medium cursor-help transition-colors group-hover/price:bg-[#dcebe2]">
        <Coins className="w-3 h-3 shrink-0" />
        <span>计费</span>
      </span>

      <div
        className={`pointer-events-none opacity-0 translate-y-1 group-hover/price:opacity-100 group-hover/price:translate-y-0 transition-all duration-150 absolute top-full mt-2 z-30 w-60 mt-surface rounded-xl p-3.5 space-y-2.5 text-xs ${
          align === 'right' ? 'right-0' : 'left-0'
        }`}
      >
        <div className="flex items-center gap-1.5 text-[#0e1913] font-semibold pb-1.5 border-b border-[#0e1913]/[0.07]">
          <Coins className="w-3.5 h-3.5 text-[#0d6637]" />
          <span>计费标准</span>
        </div>

        <div className="space-y-2.5">
          {items.map((item) => {
            if (item.billingType === 'per_call') {
              const { cost } = item.pricing as PerCallPricing;
              return (
                <div key={item.serviceKey} className="flex items-center justify-between gap-3">
                  <span className="text-[#505e56]">{item.name}</span>
                  <span className="font-mono font-semibold text-[#0e1913] shrink-0">
                    {cost === 0 ? '免费' : `${cost} 点 / 次`}
                  </span>
                </div>
              );
            }

            const { unitSize, inputCost, cacheCost, outputCost } = item.pricing as AiTokenPricing;
            const unit = unitSize === 1000000 ? '1M Token' : '1K Token';
            const mult = item.priceMultiplier ?? 1;
            return (
              <div key={item.serviceKey} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#0e1913] font-medium">{item.name}</span>
                  <span className="text-[11px] text-[#707e76]">每 {unit}</span>
                </div>
                {item.model && (
                  <div className="text-[11px] font-mono text-[#707e76]">
                    {item.model}
                    {mult !== 1 ? ` · ×${mult}` : ''}
                  </div>
                )}
                <div className="grid grid-cols-3 gap-1.5 bg-[#f4f5f4] rounded-lg p-2 text-center">
                  <div>
                    <div className="text-[10px] text-[#707e76]">输入</div>
                    <div className="font-mono font-semibold text-[#0e1913]">
                      {formatScaledCost(inputCost, mult)} 点
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#707e76]">缓存</div>
                    <div className="font-mono font-semibold text-[#0e1913]">
                      {formatScaledCost(cacheCost, mult)} 点
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#707e76]">输出</div>
                    <div className="font-mono font-semibold text-[#0e1913]">
                      {formatScaledCost(outputCost, mult)} 点
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
