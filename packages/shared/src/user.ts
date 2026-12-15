import { z } from 'zod';

export type UserRole = 'admin' | 'user';

export interface UserInfo {
  id: number;
  username: string;
  email: string;
  role: UserRole;
  enabled: boolean;
  points: number;
  createdAt: string;
}

/** 管理员更新用户入参校验 */
export const updateUserSchema = z.object({
  role: z.enum(['admin', 'user']).optional(),
  enabled: z.boolean().optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;
