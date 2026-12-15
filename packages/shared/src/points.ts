import { z } from 'zod';

export type BillingType = 'per_call' | 'ai_token';

/** 按次计费定价 */
export interface PerCallPricing {
  cost: number;
}

/** AI 按 Token 计费定价（输入 / 缓存命中 / 输出） */
export interface AiTokenPricing {
  unitSize: 1000 | 1000000;
  inputCost: number;
  cacheCost: number;
  outputCost: number;
}

export type ServicePricing = PerCallPricing | AiTokenPricing;

export interface ServiceCostItem {
  serviceKey: string;
  name: string;
  billingType: BillingType;
  pricing: ServicePricing;
  updatedAt: string;
}

export interface PointLogItem {
  id: number;
  userId: number;
  delta: number;
  balanceAfter: number;
  serviceKey: string | null;
  remark: string | null;
  createdAt: string;
}

const nonNegativeInt = z.number().int('必须为整数').min(0, '不能小于 0');

/** 管理员调整用户点数入参校验 */
export const adjustPointsSchema = z.object({
  delta: z
    .number()
    .int('点数必须为整数')
    .refine((n) => n !== 0, '变动点数不能为 0'),
  remark: z.string().trim().max(200, '备注最多 200 字').optional(),
});

/** 管理员更新服务定价入参校验 */
export const updateServiceCostSchema = z.discriminatedUnion('billingType', [
  z.object({
    billingType: z.literal('per_call'),
    pricing: z.object({
      cost: nonNegativeInt,
    }),
  }),
  z.object({
    billingType: z.literal('ai_token'),
    pricing: z.object({
      unitSize: z.union([z.literal(1000), z.literal(1000000)]),
      inputCost: nonNegativeInt,
      cacheCost: nonNegativeInt,
      outputCost: nonNegativeInt,
    }),
  }),
]);

export type AdjustPointsInput = z.infer<typeof adjustPointsSchema>;
export type UpdateServiceCostInput = z.infer<typeof updateServiceCostSchema>;

/** 格式化服务点数消耗展示文案 */
export function formatServiceCost(item: Pick<ServiceCostItem, 'billingType' | 'pricing'>): string {
  if (item.billingType === 'per_call') {
    const { cost } = item.pricing as PerCallPricing;
    return cost === 0 ? '免费' : `${cost} 点/次`;
  }

  const { unitSize, inputCost, cacheCost, outputCost } = item.pricing as AiTokenPricing;
  if (inputCost === 0 && cacheCost === 0 && outputCost === 0) {
    return '免费';
  }
  const unit = unitSize === 1000000 ? '1M Token' : '1K Token';
  return `输入 ${inputCost} · 缓存 ${cacheCost} · 输出 ${outputCost} 点/${unit}`;
}
