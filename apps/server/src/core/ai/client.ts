import OpenAI from 'openai';
import type {
  Response as OpenAIResponse,
  ResponseCreateParamsBase,
  ResponseFunctionToolCall,
  ResponseInputContent,
  ResponseInputItem,
  ResponseUsage,
  Tool,
} from 'openai/resources/responses/responses';
import type { AiReasoningEffort } from '@mark-tools/shared';
import { env } from '../../env';
import { AppError } from '../errors';
import {
  assertHasPoints,
  deductAiTokens,
  getServiceCost,
  type AiTokenUsage,
} from '../../modules/points/service';
import { appendAiSessionHistory, getAiSessionHistory } from './session';
import type {
  AiCallOptions,
  AiFunctionTool,
  AiHistoryItem,
  AiInputContentPart,
  AiResponseResult,
  AiStreamEvent,
  AiTool,
} from './types';

const DEFAULT_MAX_TOOL_ROUNDS = 8;

let openaiClient: OpenAI | null = null;

/** 按需初始化并返回 OpenAI 客户端（从 .env 读取上游地址与密钥） */
function getOpenAIClient(): OpenAI {
  if (!env.OPENAI_API_KEY) {
    throw new AppError(500, '未配置 OPENAI_API_KEY');
  }
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      baseURL: env.OPENAI_BASE_URL,
    });
  }
  return openaiClient;
}

/** 将单个多模态输入块转为 Responses API 标准结构 */
function toSdkContentPart(part: AiInputContentPart): ResponseInputContent {
  if (part.type === 'input_image') {
    return {
      type: 'input_image',
      image_url: part.image_url,
      detail: part.detail ?? 'auto',
    };
  }
  return part;
}

/** 将内部无状态历史数组转为 Responses API input 参数 */
function toSdkInput(items: AiHistoryItem[]): ResponseInputItem[] {
  return items.map((item): ResponseInputItem => {
    if ('role' in item) {
      if (item.role === 'user') {
        return {
          role: 'user',
          content:
            typeof item.content === 'string'
              ? item.content
              : item.content.map(toSdkContentPart),
        };
      }
      return {
        role: 'assistant',
        content: item.content,
        ...(item.phase ? { phase: item.phase } : {}),
      };
    }

    if (item.type === 'function_call') {
      return {
        type: 'function_call',
        call_id: item.call_id,
        name: item.name,
        arguments: item.arguments,
      };
    }

    return {
      type: 'function_call_output',
      call_id: item.call_id,
      output: item.output,
    };
  });
}

/** 拆分传给上游的工具声明与本地工具执行器映射 */
function prepareTools(tools?: AiTool[]): {
  apiTools?: Tool[];
  executors: Map<string, AiFunctionTool['execute']>;
} {
  const executors = new Map<string, AiFunctionTool['execute']>();
  if (!tools || tools.length === 0) {
    return { apiTools: undefined, executors };
  }

  const apiTools: Tool[] = tools.map((tool) => {
    if (tool.type === 'function') {
      executors.set(tool.name, tool.execute);
      return {
        type: 'function',
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
        strict: tool.strict ?? null,
      };
    }
    return tool;
  });

  return { apiTools, executors };
}

/** 累加单轮 Responses API 用量（从 input_tokens 扣除 cached_tokens 避免缓存重复计费） */
function accumulateUsage(total: AiTokenUsage, usage?: ResponseUsage | null): void {
  if (!usage) return;
  const cached = usage.input_tokens_details?.cached_tokens ?? 0;
  total.inputTokens += Math.max(0, usage.input_tokens - cached);
  total.cachedTokens += cached;
  total.outputTokens += usage.output_tokens;
}

/** 从单轮响应中提取无状态历史项、助手回复文本与待执行的本地工具调用 */
function extractRoundOutput(response: OpenAIResponse): {
  roundItems: AiHistoryItem[];
  functionCalls: ResponseFunctionToolCall[];
  assistantText: string;
} {
  const roundItems: AiHistoryItem[] = [];
  const functionCalls: ResponseFunctionToolCall[] = [];
  let assistantText = '';

  for (const item of response.output) {
    if (item.type === 'message') {
      const text = item.content
        .filter((part) => part.type === 'output_text')
        .map((part) => part.text)
        .join('');
      if (text) {
        roundItems.push({
          role: 'assistant',
          content: text,
          ...(item.phase ? { phase: item.phase } : {}),
        });
        assistantText = text;
      }
      continue;
    }

    if (item.type === 'function_call') {
      functionCalls.push(item);
      roundItems.push({
        type: 'function_call',
        call_id: item.call_id,
        name: item.name,
        arguments: item.arguments,
      });
    }
  }

  if (!assistantText && response.output_text) {
    assistantText = response.output_text;
    roundItems.push({ role: 'assistant', content: assistantText });
  }

  return { roundItems, functionCalls, assistantText };
}

/** 执行单次调用前的通用准备：校验点数、读 Redis 业务模型配置、加载历史 */
async function prepareCallContext(options: AiCallOptions) {
  await assertHasPoints(options.userId, options.serviceKey);

  const serviceConfig = await getServiceCost(options.serviceKey);
  if (serviceConfig.billingType !== 'ai_token' || !serviceConfig.model) {
    throw new AppError(500, `服务「${options.serviceKey}」未配置 AI 模型`);
  }

  const history = options.sessionId
    ? await getAiSessionHistory(options.userId, options.sessionId)
    : [];

  const userItem: AiHistoryItem = { role: 'user', content: options.input };
  const turnItems: AiHistoryItem[] = [userItem];
  const requestInput: AiHistoryItem[] = [...history, userItem];
  const { apiTools, executors } = prepareTools(options.tools);

  return {
    client: getOpenAIClient(),
    model: serviceConfig.model,
    reasoningEffort: serviceConfig.reasoningEffort,
    turnItems,
    requestInput,
    apiTools,
    executors,
    maxRounds: options.maxToolRounds ?? DEFAULT_MAX_TOOL_ROUNDS,
    totalUsage: { inputTokens: 0, cachedTokens: 0, outputTokens: 0 } as AiTokenUsage,
  };
}

/** 构造强制无状态模式（store: false）的单轮请求参数 */
function buildRequestParams(
  model: string,
  reasoningEffort: AiReasoningEffort | null,
  requestInput: AiHistoryItem[],
  instructions?: string,
  apiTools?: Tool[],
): ResponseCreateParamsBase {
  return {
    model,
    input: toSdkInput(requestInput),
    store: false,
    ...(instructions ? { instructions } : {}),
    ...(reasoningEffort ? { reasoning: { effort: reasoningEffort } } : {}),
    ...(apiTools ? { tools: apiTools } : {}),
  };
}

/** 执行一个本地函数工具并返回工具输出项 */
async function invokeLocalTool(
  call: ResponseFunctionToolCall,
  executors: Map<string, AiFunctionTool['execute']>,
): Promise<Extract<AiHistoryItem, { type: 'function_call_output' }>> {
  const execute = executors.get(call.name);
  if (!execute) {
    throw new AppError(500, `未注册的 AI 工具：${call.name}`);
  }
  const output = await execute(call.arguments);
  return {
    type: 'function_call_output',
    call_id: call.call_id,
    output,
  };
}

/** 全部轮次成功后写入 Redis 历史（滑动续期 30 天）并汇总扣减点数 */
async function finalizeTurn(
  options: AiCallOptions,
  model: string,
  text: string,
  totalUsage: AiTokenUsage,
  turnItems: AiHistoryItem[],
): Promise<AiResponseResult> {
  if (options.sessionId) {
    await appendAiSessionHistory(options.userId, options.sessionId, turnItems);
  }

  const pointsCost = options.skipBilling
    ? 0
    : await deductAiTokens(
        options.userId,
        options.serviceKey,
        totalUsage,
        options.remark,
      );

  return {
    text,
    model,
    usage: totalUsage,
    pointsCost,
    newItems: turnItems,
  };
}

/** 非流式调用 OpenAI Responses API（无状态模式 + 可选 Redis 历史 + 自动工具调用循环 + 扣点） */
export async function runAiResponse(options: AiCallOptions): Promise<AiResponseResult> {
  const ctx = await prepareCallContext(options);
  let finalText = '';

  for (let round = 0; round < ctx.maxRounds; round++) {
    const params = buildRequestParams(
      ctx.model,
      ctx.reasoningEffort,
      ctx.requestInput,
      options.instructions,
      ctx.apiTools,
    );

    const response = await ctx.client.responses.create(
      { ...params, stream: false },
      { signal: options.signal },
    );

    accumulateUsage(ctx.totalUsage, response.usage);
    const { roundItems, functionCalls, assistantText } = extractRoundOutput(response);
    ctx.turnItems.push(...roundItems);
    ctx.requestInput.push(...roundItems);
    if (assistantText) {
      finalText = assistantText;
    }

    if (functionCalls.length === 0) {
      return finalizeTurn(options, ctx.model, finalText, ctx.totalUsage, ctx.turnItems);
    }

    for (const call of functionCalls) {
      const outputItem = await invokeLocalTool(call, ctx.executors);
      ctx.turnItems.push(outputItem);
      ctx.requestInput.push(outputItem);
    }
  }

  throw new AppError(500, 'AI 工具调用超过最大轮次限制');
}

/** 流式调用 OpenAI Responses API（逐块输出增量事件，支持工具循环、Redis 历史与统一扣点） */
export async function* streamAiResponse(
  options: AiCallOptions,
): AsyncGenerator<AiStreamEvent, AiResponseResult> {
  const ctx = await prepareCallContext(options);
  let finalText = '';

  for (let round = 0; round < ctx.maxRounds; round++) {
    const params = buildRequestParams(
      ctx.model,
      ctx.reasoningEffort,
      ctx.requestInput,
      options.instructions,
      ctx.apiTools,
    );

    const stream = await ctx.client.responses.create(
      { ...params, stream: true },
      { signal: options.signal },
    );

    let completedResponse: OpenAIResponse | null = null;
    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') {
        yield { type: 'delta', text: event.delta };
      } else if (event.type === 'response.completed') {
        completedResponse = event.response;
      } else if (event.type === 'response.failed') {
        throw new AppError(502, event.response.error?.message || 'AI 响应失败');
      } else if (event.type === 'error') {
        throw new AppError(502, event.message || 'AI 流式响应异常');
      }
    }

    if (!completedResponse) {
      throw new AppError(502, 'AI 流式响应未正常完成');
    }

    accumulateUsage(ctx.totalUsage, completedResponse.usage);
    const { roundItems, functionCalls, assistantText } = extractRoundOutput(completedResponse);
    ctx.turnItems.push(...roundItems);
    ctx.requestInput.push(...roundItems);
    if (assistantText) {
      finalText = assistantText;
    }

    if (functionCalls.length === 0) {
      const result = await finalizeTurn(
        options,
        ctx.model,
        finalText,
        ctx.totalUsage,
        ctx.turnItems,
      );
      yield { type: 'done', result };
      return result;
    }

    for (const call of functionCalls) {
      yield {
        type: 'tool_call',
        callId: call.call_id,
        name: call.name,
        arguments: call.arguments,
      };
      const outputItem = await invokeLocalTool(call, ctx.executors);
      ctx.turnItems.push(outputItem);
      ctx.requestInput.push(outputItem);
      yield {
        type: 'tool_result',
        callId: call.call_id,
        name: call.name,
        output: outputItem.output,
      };
    }
  }

  throw new AppError(500, 'AI 工具调用超过最大轮次限制');
}
