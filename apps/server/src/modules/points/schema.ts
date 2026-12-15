import {
  int,
  json,
  mysqlEnum,
  mysqlTable,
  timestamp,
  varchar,
} from 'drizzle-orm/mysql-core';
import type { ServicePricing } from '@mark-tools/shared';
import { users } from '../auth/schema';

/** 服务点数计费配置表 */
export const serviceCosts = mysqlTable('service_costs', {
  serviceKey: varchar('service_key', { length: 64 }).primaryKey(),
  name: varchar('name', { length: 64 }).notNull(),
  billingType: mysqlEnum('billing_type', ['per_call', 'ai_token']).notNull(),
  pricing: json('pricing').$type<ServicePricing>().notNull(),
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
