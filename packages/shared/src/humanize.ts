import { z } from 'zod';

/** 去 AI 味儿改写风格档位 */
export const HUMANIZE_STYLES = ['natural', 'casual', 'professional', 'media'] as const;

export type HumanizeStyle = (typeof HUMANIZE_STYLES)[number];

/** 风格档位中文名称映射 */
export const HUMANIZE_STYLE_LABELS: Record<HumanizeStyle, string> = {
  natural: '自然通用',
  casual: '口语轻松',
  professional: '专业干练',
  media: '自媒体',
};

/** 去 AI 味儿统一请求参数校验 */
export const humanizeRequestSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, '请输入待改写文本')
    .max(30000, '文本长度不能超过 30000 字'),
  style: z.enum(HUMANIZE_STYLES).default('natural'),
  requirement: z.string().trim().max(500, '补充要求不能超过 500 字').optional(),
});

export type HumanizeRequestInput = z.infer<typeof humanizeRequestSchema>;

/** 去 AI 味儿完整响应结果 */
export interface HumanizeResult {
  text: string;
  model: string;
  usage: {
    inputTokens: number;
    cachedTokens: number;
    outputTokens: number;
  };
  pointsCost: number;
}

/** 工作台流式改写 SSE 事件结构 */
export type HumanizeStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; result: HumanizeResult }
  | { type: 'error'; message: string };
