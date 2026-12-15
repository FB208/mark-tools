import { z } from 'zod';

/** 创建 API Key 入参校验 */
export const createApiKeySchema = z.object({
  name: z.string().trim().min(1, '请输入密钥名称').max(64, '名称最多 64 位'),
});

/** 更新 API Key 状态入参校验 */
export const updateApiKeySchema = z.object({
  enabled: z.boolean(),
});

export interface ApiKeyItem {
  id: number;
  name: string;
  keyPrefix: string;
  key: string | null;
  enabled: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface CreateApiKeyResponse {
  item: ApiKeyItem;
  key: string;
}

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;
export type UpdateApiKeyInput = z.infer<typeof updateApiKeySchema>;
