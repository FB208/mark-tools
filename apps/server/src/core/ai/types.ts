import type { FunctionTool, Tool } from 'openai/resources/responses/responses';
import type { AiTokenUsage } from '../../modules/points/service';

/** 用户输入的单个多模态内容块（文本、外链/base64 图片、外链/base64 文件） */
export type AiInputContentPart =
  | {
      type: 'input_text';
      text: string;
    }
  | {
      type: 'input_image';
      image_url: string;
      detail?: 'low' | 'high' | 'auto' | 'original';
    }
  | {
      type: 'input_file';
      file_url?: string;
      file_data?: string;
      filename?: string;
      detail?: 'auto' | 'low' | 'high';
    };

/** 本次调用的用户输入（纯文本或多模态内容数组） */
export type AiUserInput = string | AiInputContentPart[];

/** 存入 Redis 且无状态跨上游兼容的对话历史项 */
export type AiHistoryItem =
  | {
      role: 'user';
      content: AiUserInput;
    }
  | {
      role: 'assistant';
      content: string;
      phase?: 'commentary' | 'final_answer' | null;
    }
  | {
      type: 'function_call';
      call_id: string;
      name: string;
      arguments: string;
    }
  | {
      type: 'function_call_output';
      call_id: string;
      output: string;
    };

/** 业务注册的本地函数工具定义（由底层自动执行并回传给模型） */
export interface AiFunctionTool {
  type: 'function';
  name: string;
  description?: string;
  parameters: Record<string, unknown> | null;
  strict?: boolean | null;
  execute: (argsJson: string) => Promise<string> | string;
}

/** 支持本地函数工具及透传上游内置工具（如 web_search） */
export type AiTool = AiFunctionTool | Exclude<Tool, FunctionTool>;

/** 底层 AI 调用统一入参 */
export interface AiCallOptions {
  /** 调用用户 ID（用于点数校验、扣费及隔离 Redis 会话） */
  userId: number;
  /** 业务标识（对应 service_costs.serviceKey，用于读取模型、思考强度与单价） */
  serviceKey: string;
  /** 本次用户输入（纯文本或含图片/文件的多模态内容） */
  input: AiUserInput;
  /** 系统提示词（每次独立传入，不写入对话历史） */
  instructions?: string;
  /** 业务控制的会话 ID；不传表示单次调用不读写 Redis，传入则滑动续期 30 天 */
  sessionId?: string;
  /** 可选工具列表（本地函数工具或上游内置工具） */
  tools?: AiTool[];
  /** 本地工具调用自动循环上限，默认 8 轮 */
  maxToolRounds?: number;
  /** 写入点数流水的备注 */
  remark?: string;
  /** 为 true 时跳过内部扣点，由上层多步流程汇总后统一扣费 */
  skipBilling?: boolean;
  /** 可选取消信号 */
  signal?: AbortSignal;
}

/** 单次完整调用（含多轮工具调用）的最终结果 */
export interface AiResponseResult {
  text: string;
  model: string;
  usage: AiTokenUsage;
  pointsCost: number;
  newItems: AiHistoryItem[];
}

/** 流式调用向外产出的事件 */
export type AiStreamEvent =
  | {
      type: 'delta';
      text: string;
    }
  | {
      type: 'tool_call';
      callId: string;
      name: string;
      arguments: string;
    }
  | {
      type: 'tool_result';
      callId: string;
      name: string;
      output: string;
    }
  | {
      type: 'done';
      result: AiResponseResult;
    };
