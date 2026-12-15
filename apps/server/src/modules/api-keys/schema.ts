import {
  boolean,
  char,
  int,
  mysqlTable,
  timestamp,
  varchar,
} from 'drizzle-orm/mysql-core';
import { users } from '../auth/schema';

/** API Key 表结构 */
export const apiKeys = mysqlTable('api_keys', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 64 }).notNull(),
  keyPrefix: varchar('key_prefix', { length: 24 }).notNull(),
  keyValue: varchar('key_value', { length: 64 }),
  keyHash: char('key_hash', { length: 64 }).notNull().unique(),
  enabled: boolean('enabled').notNull().default(true),
  lastUsedAt: timestamp('last_used_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
