import type { HumanizeResult, HumanizeStyle } from '@mark-tools/shared';
import {
  streamAiResponse,
  type AiResponseResult,
  type AiStreamEvent,
} from '../../core/ai';
import { AppError } from '../../core/errors';
import { deductAiTokens, SERVICE_KEYS, type AiTokenUsage } from '../points/service';

type DirectHumanizeStyle = Exclude<HumanizeStyle, 'media'>;

const STYLE_PROMPTS: Record<DirectHumanizeStyle, string> = {
  natural:
    '目标风格：自然通用。流畅克制的自然书面表达，像真人正常写作，不刻意端着也不过度口语。',
  casual:
    '目标风格：口语轻松。像和朋友聊天或写日常随笔，用词松弛、自然接地气。',
  professional:
    '目标风格：专业干练。面向汇报、技术文档或工作邮件，直接利落、少形容词、去掉公文腔和客套话。',
};

const BASE_INSTRUCTIONS = [
  '你是一位资深文字编辑。请将用户提供的文本改写为自然、真实的人类表达，彻底去除 AI 写作痕迹，默认保持原文语言（目标风格或补充要求另有说明时除外）。',
  '改写规则：',
  '1. 删除套话与机械过渡：去掉“首先/其次/最后”“总而言之/综上所述”“值得注意的是”“不可否认”“在当今……的背景下”等模板衔接与空洞开场或总结。',
  '2. 禁用高频 AI 词与虚泛修饰：避开“赋能、抓手、闭环、底层逻辑、重中之重、深刻、极大地、显著”（英文避开 delve、tapestry、testament、pivotal、crucial、paramount、landscape 等），改用直白具体的动词和日常词汇。',
  '3. 打破工整句式：拆掉刻板的三连排比、工整对称句与否定排比（如“不是 A，而是 B”“不仅 X，而且 Y”），避免滥用破折号；拉开长短句差异，让表达有自然呼吸感。',
  '4. 严格保真：完整保留原文全部核心事实、观点、数据、专有名词、链接及基础段落/Markdown 结构，不编造新信息，不遗漏关键点。',
  '5. 干净输出：原文有标题才生成标题，有标签才生成标签，只有正文就只改写正文，禁止自动添加原文没有的格式、开场白、说明、引号包裹或结尾注释。',
].join('\n');

const MEDIA_EXTRACT_INSTRUCTIONS = [
  '第一行先如实标注原文包含的元素（仅从「标题、正文、标签」中列出原文实际存在的项，例如「原文元素：正文」或「原文元素：标题、正文、标签」）。',
  '再把下面的文本提炼成简短的中文事实要点，只保留核心信息，去掉原文的句式、修辞、过渡语、精确到分钟的时间和琐碎数据。',
  '外文内容直接提炼成中文意思，不要保留英文原句。只输出上述内容，不要写文章，不要加说明。',
].join('\n');

const MEDIA_REWRITE_BASE = [
  '根据下面的事实要点，重新写成一篇适合发布到微信公众号的内容。',
  '要求：',
  '1. 彻底去除 AI 味，不要套模板，用自然真实的中文表达。',
  '2. 风格为短平快的犀利资讯，带点自然的吐槽感。',
  '3. 允许自由重组结构、意译与改换表达方式，允许省略琐碎细节，也允许适度补充上下文或个人看法，但不要编造虚假事实。',
  '4. 严格遵循首行「原文元素」：原文有标题才生成标题，有标签才生成标签，只有正文就只改写正文；禁止自动添加原文没有的标题、标签、小标题或 Markdown 格式，也不要加任何开场白或额外说明。',
].join('\n');

export interface HumanizeOptions {
  userId: number;
  text: string;
  style: HumanizeStyle;
  requirement?: string;
  remark: string;
  signal?: AbortSignal;
}

/** 组装常规风格（自然通用/口语轻松/专业干练）的系统改写指令 */
export function buildHumanizeInstructions(
  style: DirectHumanizeStyle,
  requirement?: string,
): string {
  const parts = [BASE_INSTRUCTIONS, STYLE_PROMPTS[style]];
  if (requirement) {
    parts.push(`补充要求：${requirement}`);
  }
  return parts.join('\n');
}

/** 组装自媒体风格第 2 步（脱离原文重写）的系统指令 */
function buildMediaRewriteInstructions(requirement?: string): string {
  if (!requirement) {
    return MEDIA_REWRITE_BASE;
  }
  return `${MEDIA_REWRITE_BASE}\n\n补充要求：${requirement}`;
}

/** 自媒体两步脱壳重写：先提纯事实切断原句惯性，再脱离原文流式重写并合并扣点 */
async function* streamMediaHumanize(
  options: HumanizeOptions,
): AsyncGenerator<AiStreamEvent, AiResponseResult> {
  let step1Result: AiResponseResult | null = null;
  for await (const event of streamAiResponse({
    userId: options.userId,
    serviceKey: SERVICE_KEYS.HUMANIZE_TEXT,
    input: options.text,
    instructions: MEDIA_EXTRACT_INSTRUCTIONS,
    skipBilling: true,
    signal: options.signal,
  })) {
    if (event.type === 'done') {
      step1Result = event.result;
    }
  }

  if (!step1Result) {
    throw new AppError(502, 'AI 响应未正常完成');
  }

  let step2Result: AiResponseResult | null = null;
  for await (const event of streamAiResponse({
    userId: options.userId,
    serviceKey: SERVICE_KEYS.HUMANIZE_TEXT,
    input: step1Result.text,
    instructions: buildMediaRewriteInstructions(options.requirement),
    skipBilling: true,
    signal: options.signal,
  })) {
    if (event.type === 'delta') {
      yield event;
    } else if (event.type === 'done') {
      step2Result = event.result;
    }
  }

  if (!step2Result) {
    throw new AppError(502, 'AI 响应未正常完成');
  }

  const totalUsage: AiTokenUsage = {
    inputTokens: step1Result.usage.inputTokens + step2Result.usage.inputTokens,
    cachedTokens: step1Result.usage.cachedTokens + step2Result.usage.cachedTokens,
    outputTokens: step1Result.usage.outputTokens + step2Result.usage.outputTokens,
  };
  const pointsCost = await deductAiTokens(
    options.userId,
    SERVICE_KEYS.HUMANIZE_TEXT,
    totalUsage,
    options.remark,
  );

  const merged: AiResponseResult = {
    text: step2Result.text,
    model: step2Result.model,
    usage: totalUsage,
    pointsCost,
    newItems: step2Result.newItems,
  };
  yield { type: 'done', result: merged };
  return merged;
}

/** 流式执行去 AI 味儿改写（自媒体走两步脱壳重写，其余风格走单次流式保真改写） */
export function streamHumanizeText(
  options: HumanizeOptions,
): AsyncGenerator<AiStreamEvent, AiResponseResult> {
  if (options.style === 'media') {
    return streamMediaHumanize(options);
  }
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
