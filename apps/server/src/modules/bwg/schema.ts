import {
  bigint,
  int,
  mysqlTable,
  timestamp,
  varchar,
} from 'drizzle-orm/mysql-core';
import { users } from '../auth/schema';

/** 搬瓦工服务器流量监控配置表 */
export const bwgServers = mysqlTable('bwg_servers', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 64 }).notNull(),
  veid: varchar('veid', { length: 32 }).notNull(),
  apiKey: varchar('api_key', { length: 255 }).notNull(),
  totalBytes: bigint('total_bytes', { mode: 'number' }),
  usedBytes: bigint('used_bytes', { mode: 'number' }),
  nextResetTs: bigint('next_reset_ts', { mode: 'number' }),
  notifiedThreshold: int('notified_threshold').notNull().default(0),
  lastSyncedAt: timestamp('last_synced_at'),
  lastError: varchar('last_error', { length: 255 }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow().onUpdateNow(),
});
