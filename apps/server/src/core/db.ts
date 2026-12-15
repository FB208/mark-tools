import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import { env } from '../env';

const pool = mysql.createPool(env.DATABASE_URL);

/** Drizzle MySQL 数据库实例 */
export const db = drizzle(pool);
