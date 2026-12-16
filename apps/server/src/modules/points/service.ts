import { asc, desc, eq, sql } from 'drizzle-orm';
import type {
  AiModelItem,
  AiReasoningEffort,
  AiTokenPricing,
  BillingType,
  CreateAiModelInput,
  PerCallPricing,
  PointLogItem,
  ServiceCostItem,
  ServicePricing,
  UpdateAiModelInput,
  UpdateServiceCostInput,
} from '@mark-tools/shared';
import { db } from '../../core/db';
import { redis } from '../../core/redis';
import { AppError } from '../../core/errors';
import { users } from '../auth/schema';
import { aiModels, pointLogs, serviceCosts } from './schema';

const SERVICE_COSTS_REDIS_KEY = 'mt:service_costs';

export const SERVICE_KEYS = {
  EMAIL_SEND: 'email_send',
  BWG_API: 'bwg_api',
  AI_CHAT_TEST: 'ai_chat_test',
  HUMANIZE_TEXT: 'humanize_text',
} as const;

interface DefaultAiModel {
  model: string;
  name: string;
  pricing: AiTokenPricing;
}

interface DefaultServiceCost {
  serviceKey: string;
  name: string;
  billingType: BillingType;
  pricing: ServicePricing;
  model?: string | null;
  reasoningEffort?: AiReasoningEffort | null;
  priceMultiplier?: string;
}

const DEFAULT_AI_MODELS: DefaultAiModel[] = [
  {
    model: 'gpt-5-mini',
    name: 'GPT-5 Mini',
    pricing: {
      unitSize: 1000000,
      inputCost: 10,
      cacheCost: 1,
      outputCost: 40,
    },
  },
];

const DEFAULT_SERVICE_COSTS: DefaultServiceCost[] = [
  {
    serviceKey: SERVICE_KEYS.EMAIL_SEND,
    name: '发送邮件',
    billingType: 'per_call',
    pricing: { cost: 1 },
  },
  {
    serviceKey: SERVICE_KEYS.BWG_API,
    name: '搬瓦工接口访问',
    billingType: 'per_call',
    pricing: { cost: 1 },
  },
  {
    serviceKey: SERVICE_KEYS.AI_CHAT_TEST,
    name: '对话测试',
    billingType: 'ai_token',
    model: 'gpt-5-mini',
    reasoningEffort: null,
    priceMultiplier: '1.00',
    pricing: DEFAULT_AI_MODELS[0].pricing,
  },
  {
    serviceKey: SERVICE_KEYS.HUMANIZE_TEXT,
    name: '去AI味儿',
    billingType: 'ai_token',
    model: 'gpt-5-mini',
    reasoningEffort: null,
    priceMultiplier: '1.00',
    pricing: DEFAULT_AI_MODELS[0].pricing,
  },
];

export interface AiTokenUsage {
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
}

/** 将 AI 模型数据库行转换为共享结构 */
function toAiModelItem(row: typeof aiModels.$inferSelect): AiModelItem {
  return {
    model: row.model,
    name: row.name,
    pricing: row.pricing,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 将服务配置数据库行转换为共享结构（如传入模型定价则自动使用模型最新基础定价） */
function toServiceCostItem(
  row: typeof serviceCosts.$inferSelect,
  modelPricing?: AiTokenPricing,
): ServiceCostItem {
  return {
    serviceKey: row.serviceKey,
    name: row.name,
    billingType: row.billingType,
    pricing: row.billingType === 'ai_token' && modelPricing ? modelPricing : row.pricing,
    model: row.model ?? null,
    reasoningEffort: row.reasoningEffort ?? null,
    priceMultiplier: Number(row.priceMultiplier),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 将全部服务计费与 AI 配置全量刷新到 Redis（联查模型表保证基础单价一致） */
export async function syncServiceCostsToRedis(): Promise<void> {
  const [modelRows, costRows] = await Promise.all([
    db.select().from(aiModels),
    db.select().from(serviceCosts),
  ]);
  const modelPricingMap = new Map(modelRows.map((m) => [m.model, m.pricing]));

  const pipeline = redis.pipeline();
  pipeline.del(SERVICE_COSTS_REDIS_KEY);
  for (const row of costRows) {
    const modelPricing = row.model ? modelPricingMap.get(row.model) : undefined;
    pipeline.hset(
      SERVICE_COSTS_REDIS_KEY,
      row.serviceKey,
      JSON.stringify(toServiceCostItem(row, modelPricing)),
    );
  }
  await pipeline.exec();
}

/** 启动时幂等写入默认模型与服务配置，并全量加载到 Redis */
export async function ensureDefaultServiceCosts(): Promise<void> {
  for (const item of DEFAULT_AI_MODELS) {
    await db
      .insert(aiModels)
      .values(item)
      .onDuplicateKeyUpdate({ set: { model: item.model } });
  }
  for (const item of DEFAULT_SERVICE_COSTS) {
    await db
      .insert(serviceCosts)
      .values(item)
      .onDuplicateKeyUpdate({ set: { serviceKey: item.serviceKey } });
  }
  await syncServiceCostsToRedis();
}

/** 查询全部 AI 模型及基础定价 */
export async function listAiModels(): Promise<AiModelItem[]> {
  const rows = await db.select().from(aiModels).orderBy(asc(aiModels.model));
  return rows.map(toAiModelItem);
}

/** 新增 AI 模型基础定价 */
export async function createAiModel(input: CreateAiModelInput): Promise<AiModelItem> {
  const [exists] = await db
    .select({ model: aiModels.model })
    .from(aiModels)
    .where(eq(aiModels.model, input.model))
    .limit(1);

  if (exists) {
    throw new AppError(400, `模型「${input.model}」已存在`);
  }

  await db.insert(aiModels).values({
    model: input.model,
    name: input.name,
    pricing: input.pricing,
  });

  const [created] = await db
    .select()
    .from(aiModels)
    .where(eq(aiModels.model, input.model))
    .limit(1);

  return toAiModelItem(created);
}

/** 更新 AI 模型标识、名称与基础定价，并自动联动所有选用该模型的业务与 Redis 缓存 */
export async function updateAiModel(
  currentModel: string,
  input: UpdateAiModelInput,
): Promise<AiModelItem> {
  const [exists] = await db
    .select({ model: aiModels.model })
    .from(aiModels)
    .where(eq(aiModels.model, currentModel))
    .limit(1);

  if (!exists) {
    throw new AppError(404, `模型「${currentModel}」不存在`);
  }

  const targetModel = input.model;
  if (targetModel !== currentModel) {
    const [conflict] = await db
      .select({ model: aiModels.model })
      .from(aiModels)
      .where(eq(aiModels.model, targetModel))
      .limit(1);

    if (conflict) {
      throw new AppError(400, `模型「${targetModel}」已存在`);
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(aiModels)
      .set({ model: targetModel, name: input.name, pricing: input.pricing })
      .where(eq(aiModels.model, currentModel));

    await tx
      .update(serviceCosts)
      .set({ model: targetModel, pricing: input.pricing })
      .where(eq(serviceCosts.model, currentModel));
  });

  await syncServiceCostsToRedis();

  const [updated] = await db
    .select()
    .from(aiModels)
    .where(eq(aiModels.model, targetModel))
    .limit(1);

  return toAiModelItem(updated);
}

/** 删除未被业务使用的 AI 模型 */
export async function deleteAiModel(model: string): Promise<void> {
  const [used] = await db
    .select({ name: serviceCosts.name })
    .from(serviceCosts)
    .where(eq(serviceCosts.model, model))
    .limit(1);

  if (used) {
    throw new AppError(400, `服务「${used.name}」正在使用该模型，无法删除`);
  }

  await db.delete(aiModels).where(eq(aiModels.model, model));
}

/** 查询全部服务计费与 AI 配置（联查模型表返回最新基础单价） */
export async function listServiceCosts(): Promise<ServiceCostItem[]> {
  const [modelRows, costRows] = await Promise.all([
    db.select().from(aiModels),
    db.select().from(serviceCosts),
  ]);
  const modelPricingMap = new Map(modelRows.map((m) => [m.model, m.pricing]));
  return costRows.map((row) =>
    toServiceCostItem(row, row.model ? modelPricingMap.get(row.model) : undefined),
  );
}

/** 查询单个服务配置（优先从 Redis 缓存读取，未命中时回源 MySQL 并回填） */
export async function getServiceCost(serviceKey: string): Promise<ServiceCostItem> {
  const cached = await redis.hget(SERVICE_COSTS_REDIS_KEY, serviceKey);
  if (cached) {
    return JSON.parse(cached) as ServiceCostItem;
  }

  const [row] = await db
    .select()
    .from(serviceCosts)
    .where(eq(serviceCosts.serviceKey, serviceKey))
    .limit(1);

  if (!row) {
    throw new AppError(500, `未找到服务计费配置：${serviceKey}`);
  }

  let modelPricing: AiTokenPricing | undefined;
  if (row.billingType === 'ai_token' && row.model) {
    const [modelRow] = await db
      .select({ pricing: aiModels.pricing })
      .from(aiModels)
      .where(eq(aiModels.model, row.model))
      .limit(1);
    modelPricing = modelRow?.pricing;
  }

  const item = toServiceCostItem(row, modelPricing);
  await redis.hset(SERVICE_COSTS_REDIS_KEY, serviceKey, JSON.stringify(item));
  return item;
}

/** 判断服务配置是否免费 */
function isFreeService(config: Pick<ServiceCostItem, 'billingType' | 'pricing' | 'priceMultiplier'>): boolean {
  if (config.billingType === 'per_call') {
    return (config.pricing as PerCallPricing).cost === 0;
  }
  if (config.priceMultiplier <= 0) return true;
  const p = config.pricing as AiTokenPricing;
  return p.inputCost === 0 && p.cacheCost === 0 && p.outputCost === 0;
}

/** 执行业务前检查用户点数是否大于 0（免费服务直接放行） */
export async function assertHasPoints(userId: number, serviceKey: string): Promise<void> {
  const config = await getServiceCost(serviceKey);
  if (isFreeService(config)) {
    return;
  }

  const [user] = await db
    .select({ points: users.points })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user || user.points <= 0) {
    throw new AppError(402, '点数不足');
  }
}

/** 在事务内变动用户点数（允许为负）并写入变动流水 */
async function applyPointsDelta(
  userId: number,
  delta: number,
  serviceKey: string | null,
  remark?: string,
): Promise<number> {
  return db.transaction(async (tx) => {
    const [exists] = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!exists) {
      throw new AppError(404, '用户不存在');
    }

    await tx
      .update(users)
      .set({ points: sql`${users.points} + ${delta}` })
      .where(eq(users.id, userId));

    const [updated] = await tx
      .select({ points: users.points })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    await tx.insert(pointLogs).values({
      userId,
      delta,
      balanceAfter: updated.points,
      serviceKey,
      remark: remark ?? null,
    });

    return updated.points;
  });
}

/** 按次服务执行成功后扣减点数并记流水 */
export async function deductPerCall(
  userId: number,
  serviceKey: string,
  remark?: string,
): Promise<number> {
  const config = await getServiceCost(serviceKey);
  const { cost } = config.pricing as PerCallPricing;
  if (cost <= 0) return 0;

  await applyPointsDelta(userId, -cost, serviceKey, remark);
  return cost;
}

/** AI Token 服务执行成功后按「模型基础单价 × 业务倍率」合并算费、扣减并记 1 条流水 */
export async function deductAiTokens(
  userId: number,
  serviceKey: string,
  usage: AiTokenUsage,
  remark?: string,
): Promise<number> {
  const config = await getServiceCost(serviceKey);
  if (config.priceMultiplier <= 0) return 0;

  const { unitSize, inputCost, cacheCost, outputCost } = config.pricing as AiTokenPricing;
  const raw =
    (usage.inputTokens * inputCost +
      usage.cachedTokens * cacheCost +
      usage.outputTokens * outputCost) *
    config.priceMultiplier;
  const amount = Math.ceil(raw / unitSize);
  if (amount <= 0) return 0;

  const usageNote = `输入 ${usage.inputTokens} / 缓存 ${usage.cachedTokens} / 输出 ${usage.outputTokens} token`;
  const finalRemark = remark ? `${remark}（${usageNote}）` : usageNote;
  await applyPointsDelta(userId, -amount, serviceKey, finalRemark);
  return amount;
}

/** 管理员手动增减用户点数并记流水 */
export async function adjustUserPoints(
  userId: number,
  delta: number,
  remark?: string,
): Promise<number> {
  return applyPointsDelta(userId, delta, null, remark || (delta > 0 ? '管理员充值' : '管理员扣减'));
}

/** 管理员更新服务计费与 AI 配置（AI 业务自动关联模型定价），并同步刷新 Redis 缓存 */
export async function updateServiceCost(
  serviceKey: string,
  input: UpdateServiceCostInput,
): Promise<ServiceCostItem> {
  const existing = await getServiceCost(serviceKey);
  if (existing.billingType !== input.billingType) {
    throw new AppError(400, '计费类型不匹配');
  }

  let linkedPricing: AiTokenPricing | undefined;
  if (input.billingType === 'ai_token') {
    const [modelRow] = await db
      .select({ pricing: aiModels.pricing })
      .from(aiModels)
      .where(eq(aiModels.model, input.model))
      .limit(1);

    if (!modelRow) {
      throw new AppError(400, `模型「${input.model}」不存在`);
    }
    linkedPricing = modelRow.pricing;

    await db
      .update(serviceCosts)
      .set({
        model: input.model,
        reasoningEffort: input.reasoningEffort ?? null,
        priceMultiplier: input.priceMultiplier.toFixed(2),
        pricing: linkedPricing,
      })
      .where(eq(serviceCosts.serviceKey, serviceKey));
  } else {
    await db
      .update(serviceCosts)
      .set({ pricing: input.pricing })
      .where(eq(serviceCosts.serviceKey, serviceKey));
  }

  const [row] = await db
    .select()
    .from(serviceCosts)
    .where(eq(serviceCosts.serviceKey, serviceKey))
    .limit(1);

  const item = toServiceCostItem(row, linkedPricing);
  await redis.hset(SERVICE_COSTS_REDIS_KEY, serviceKey, JSON.stringify(item));
  return item;
}

/** 查询指定用户近期点数变动流水 */
export async function listUserPointLogs(userId: number, limit = 100): Promise<PointLogItem[]> {
  const rows = await db
    .select()
    .from(pointLogs)
    .where(eq(pointLogs.userId, userId))
    .orderBy(desc(pointLogs.id))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    delta: row.delta,
    balanceAfter: row.balanceAfter,
    serviceKey: row.serviceKey,
    remark: row.remark,
    createdAt: row.createdAt.toISOString(),
  }));
}
