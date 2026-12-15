import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import mysql from 'mysql2/promise';
import { env } from '../env';
import { db } from './db';

const currentDir = dirname(fileURLToPath(import.meta.url));

/** 启动时自动建库，并按 Drizzle 迁移版本记录自动升级数据表 */
export async function initDatabase(): Promise<void> {
  const url = new URL(env.DATABASE_URL);
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''));

  // 1. 若目标数据库不存在则自动创建
  const serverUrl = new URL(env.DATABASE_URL);
  serverUrl.pathname = '/';
  const conn = await mysql.createConnection(serverUrl.toString());
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName.replace(/`/g, '')}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await conn.end();
  }

  // 2. 比对 __drizzle_migrations 版本表并自动执行未应用的 SQL 迁移
  const prodFolder = resolve(currentDir, '../drizzle');
  const migrationsFolder = existsSync(prodFolder)
    ? prodFolder
    : resolve(currentDir, '../../drizzle');
  await migrate(db, { migrationsFolder });
}
