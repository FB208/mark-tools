import type { HumanizeResult, HumanizeStyle } from '@mark-tools/shared';
import { streamAiResponse } from '../../core/ai';
import { AppError } from '../../core/errors';
import { SERVICE_KEYS } from '../points/service';

const STYLE_PROMPTS: Record<HumanizeStyle, string> = {
  natural:
    '目标风格：自然通用。流畅克制的自然书面表达，像真人正常写作，不刻意端着也不过度口语。',
  casual:
    '目标风格：口语轻松。像和朋友聊天或写日常随笔，用词松弛、自然接地气。',
  professional:
    '目标风格：专业干练。面向汇报、技术文档或工作邮件，直接利落、少形容词、去掉公文腔和客套话。',
  media:
    '目标风格：自媒体。面向公众号、博客或社交平台，短句节奏明快、有画面感和表达态度，不浮夸低俗。',
};

const BASE_INSTRUCTIONS = [
  '你是一位资深文字编辑。请将用户提供的文本改写为自然、真实的人类表达，彻底去除 AI 写作痕迹，并保持原文语言不变。',
  '改写规则：',
  '1. 删除套话与机械过渡：去掉“首先/其次/最后”“总而言之/综上所述”“值得注意的是”“不可否认”“在当今……的背景下”等模板衔接与空洞开场或总结。',
  '2. 禁用高频 AI 词与虚泛修饰：避开“赋能、抓手、闭环、底层逻辑、重中之重、深刻、极大地、显著”（英文避开 delve、tapestry、testament、pivotal、crucial、paramount、landscape 等），改用直白具体的动词和日常词汇。',
  '3. 打破工整句式：拆掉刻板的三连排比、工整对称句与否定排比（如“不是 A，而是 B”“不仅 X，而且 Y”），避免滥用破折号；拉开长短句差异，让表达有自然呼吸感。',
  '4. 严格保真：完整保留原文全部核心事实、观点、数据、专有名词、链接及基础段落/Markdown 结构，不编造新信息，不遗漏关键点。',
  '5. 干净输出：只输出改写后的正文，不加任何开场白、说明、引号包裹或结尾注释。',
].join('\n');

export interface HumanizeOptions {
  userId: number;
  text: string;
  style: HumanizeStyle;
  requirement?: string;
  remark: string;
  signal?: AbortSignal;
}

/** 根据风格档位与补充要求组装去 AI 味儿系统指令 */
export function buildHumanizeInstructions(style: HumanizeStyle, requirement?: string): string {
  const parts = [BASE_INSTRUCTIONS, STYLE_PROMPTS[style]];
  if (requirement) {
    parts.push(`补充要求：${requirement}`);
  }
  return parts.join('\n');
}

/** 流式执行去 AI 味儿改写（无状态单次调用，不写入 Redis 历史） */
export function streamHumanizeText(options: HumanizeOptions) {
  return streamAiResponse({
    userId: options.userId,
    serviceKey: SERVICE_KEYS.HUMANIZE_TEXT,
    input: options.text,
    instructions: buildHumanizeInstructions(options.style, options.requirement),
    remark: options.remark,
    signal: options.signal,
  });
}

/** 完整执行去 AI 味儿改写（内部对上游同样走流式消费，避免长文本等待超时） */
export async function humanizeText(options: HumanizeOptions): Promise<HumanizeResult> {
  for await (const event of streamHumanizeText(options)) {
    if (event.type === 'done') {
      return {
        text: event.result.text,
        model: event.result.model,
        usage: event.result.usage,
        pointsCost: event.result.pointsCost,
      };
    }
  }
  throw new AppError(502, 'AI 响应未正常完成');
}
