import { z } from 'zod';

/** 新增搬瓦工服务器入参校验 */
export const createBwgServerSchema = z.object({
  name: z.string().trim().min(1, '请输入服务器名称').max(64, '名称最多 64 位'),
  veid: z.string().trim().min(1, '请输入服务器 VEID').max(32, 'VEID 最多 32 位'),
  apiKey: z.string().trim().min(1, '请输入 API Key').max(128, 'API Key 最多 128 位'),
});

/** 编辑搬瓦工服务器入参校验 */
export const updateBwgServerSchema = z.object({
  name: z.string().trim().min(1, '请输入服务器名称').max(64, '名称最多 64 位'),
  veid: z.string().trim().min(1, '请输入服务器 VEID').max(32, 'VEID 最多 32 位'),
  apiKey: z.string().trim().max(128, 'API Key 最多 128 位').optional(),
});

/** 搬瓦工服务器流量视图项 */
export interface BwgServerItem {
  id: number;
  name: string;
  veid: string;
  apiKeyMasked: string;
  totalBytes: number | null;
  usedBytes: number | null;
  remainingBytes: number | null;
  usagePercent: number | null;
  nextResetAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  notifiedThreshold: number;
  createdAt: string;
}

export type CreateBwgServerInput = z.infer<typeof createBwgServerSchema>;
export type UpdateBwgServerInput = z.infer<typeof updateBwgServerSchema>;
