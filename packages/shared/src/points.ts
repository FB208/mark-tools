import { z } from 'zod';

export type BillingType = 'per_call' | 'ai_token';

/** OpenAI Responses API 思考强度可选档位 */
export const AI_REASONING_EFFORTS = [
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
] as const;

export type AiReasoningEffort = (typeof AI_REASONING_EFFORTS)[number];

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

/** AI 模型基础定价项 */
export interface AiModelItem {
  model: string;
  name: string;
  pricing: AiTokenPricing;
  updatedAt: string;
}

export interface ServiceCostItem {
  serviceKey: string;
  name: string;
  billingType: BillingType;
  pricing: ServicePricing;
  model: string | null;
  reasoningEffort: AiReasoningEffort | null;
  priceMultiplier: number;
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

const aiTokenPricingSchema = z.object({
  unitSize: z.union([z.literal(1000), z.literal(1000000)]),
  inputCost: nonNegativeInt,
  cacheCost: nonNegativeInt,
  outputCost: nonNegativeInt,
});

const priceMultiplierSchema = z
  .number()
  .min(0, '倍率不能小于 0')
  .max(1000, '倍率不能超过 1000')
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, '倍率最多支持两位小数');

/** 管理员调整用户点数入参校验 */
export const adjustPointsSchema = z.object({
  delta: z
    .number()
    .int('点数必须为整数')
    .refine((n) => n !== 0, '变动点数不能为 0'),
  remark: z.string().trim().max(200, '备注最多 200 字').optional(),
});

/** 管理员新增 AI 模型价格入参校验 */
export const createAiModelSchema = z.object({
  model: z.string().trim().min(1, '请填写模型标识').max(100, '模型标识最多 100 字'),
  name: z.string().trim().min(1, '请填写模型名称').max(64, '模型名称最多 64 字'),
  pricing: aiTokenPricingSchema,
});

/** 管理员更新 AI 模型价格与标识入参校验 */
export const updateAiModelSchema = z.object({
  model: z.string().trim().min(1, '请填写模型标识').max(100, '模型标识最多 100 字'),
  name: z.string().trim().min(1, '请填写模型名称').max(64, '模型名称最多 64 字'),
  pricing: aiTokenPricingSchema,
});

/** 管理员更新服务定价与 AI 参数入参校验 */
export const updateServiceCostSchema = z.discriminatedUnion('billingType', [
  z.object({
    billingType: z.literal('per_call'),
    pricing: z.object({
      cost: nonNegativeInt,
    }),
  }),
  z.object({
    billingType: z.literal('ai_token'),
    model: z.string().trim().min(1, '请选择模型').max(100, '模型标识最多 100 字'),
    reasoningEffort: z.enum(AI_REASONING_EFFORTS).nullable().optional(),
    priceMultiplier: priceMultiplierSchema,
  }),
]);

export type AdjustPointsInput = z.infer<typeof adjustPointsSchema>;
export type CreateAiModelInput = z.infer<typeof createAiModelSchema>;
export type UpdateAiModelInput = z.infer<typeof updateAiModelSchema>;
export type UpdateServiceCostInput = z.infer<typeof updateServiceCostSchema>;

/** 计算并格式化按倍率折算后的单价（保留最多两位小数，去除末尾 0） */
export function formatScaledCost(baseCost: number, multiplier = 1): string {
  const value = Math.round(baseCost * multiplier * 100) / 100;
  return Number.isInteger(value) ? String(value) : String(value);
}

/** 格式化 AI 模型基础定价展示文案 */
export function formatAiTokenPricing(pricing: AiTokenPricing, multiplier = 1): string {
  if (multiplier === 0 || (pricing.inputCost === 0 && pricing.cacheCost === 0 && pricing.outputCost === 0)) {
    return '免费';
  }
  const unit = pricing.unitSize === 1000000 ? '1M Token' : '1K Token';
  return `输入 ${formatScaledCost(pricing.inputCost, multiplier)} · 缓存 ${formatScaledCost(pricing.cacheCost, multiplier)} · 输出 ${formatScaledCost(pricing.outputCost, multiplier)} 点/${unit}`;
}

/** 格式化服务点数消耗展示文案 */
export function formatServiceCost(
  item: Pick<ServiceCostItem, 'billingType' | 'pricing' | 'priceMultiplier'>,
): string {
  if (item.billingType === 'per_call') {
    const { cost } = item.pricing as PerCallPricing;
    return cost === 0 ? '免费' : `${cost} 点/次`;
  }

  return formatAiTokenPricing(item.pricing as AiTokenPricing, item.priceMultiplier);
}
