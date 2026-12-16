import {
  decimal,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  timestamp,
  varchar,
} from 'drizzle-orm/mysql-core';
import type { AiReasoningEffort, AiTokenPricing, ServicePricing } from '@mark-tools/shared';
import { users } from '../auth/schema';

/** AI 模型基础定价表 */
export const aiModels = mysqlTable('ai_models', {
  model: varchar('model', { length: 100 }).primaryKey(),
  name: varchar('name', { length: 64 }).notNull(),
  pricing: json('pricing').$type<AiTokenPricing>().notNull(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().onUpdateNow(),
});

/** 服务点数计费与 AI 模型配置表 */
export const serviceCosts = mysqlTable('service_costs', {
  serviceKey: varchar('service_key', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 64 }).notNull(),
  billingType: mysqlEnum('billing_type', ['per_call', 'ai_token']).notNull(),
  pricing: json('pricing').$type<ServicePricing>().notNull(),
  model: varchar('model', { length: 100 }),
  reasoningEffort: varchar('reasoning_effort', { length: 32 }).$type<AiReasoningEffort | null>(),
  priceMultiplier: decimal('price_multiplier', { precision: 8, scale: 2 })
    .notNull()
    .default('1.00'),
  updatedAt: timestamp('updated_at').notNull().defaultNow().onUpdateNow(),
});

/** 用户点数变动流水表 */
export const pointLogs = mysqlTable('point_logs', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  delta: int('delta').notNull(),
  balanceAfter: int('balance_after').notNull(),
  serviceKey: varchar('service_key', { length: 64 }),
  remark: varchar('remark', { length: 200 }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
