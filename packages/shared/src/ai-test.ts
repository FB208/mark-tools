import { z } from 'zod';

/** 对话测试会话列表项 */
export interface AiTestSessionItem {
  id: string;
  title: string;
  updatedAt: string;
}

/** 对话测试历史消息项（纯文本与工具调用记录） */
export type AiTestHistoryItem =
  | {
      role: 'user';
      content: string;
    }
  | {
      role: 'assistant';
      content: string;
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

/** 对话测试单轮完成后的用量与扣点汇总 */
export interface AiTestDoneResult {
  text: string;
  model: string;
  usage: {
    inputTokens: number;
    cachedTokens: number;
    outputTokens: number;
  };
  pointsCost: number;
}

/** 对话测试流式 SSE 事件 */
export type AiTestStreamEvent =
  | {
      type: 'session';
      session: AiTestSessionItem;
    }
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
      result: AiTestDoneResult;
    }
  | {
      type: 'error';
      message: string;
    };

/** 发送对话测试消息入参校验 */
export const aiTestChatSchema = z.object({
  sessionId: z.string().trim().min(1).max(64).optional(),
  message: z.string().trim().min(1, '请输入消息内容'),
  instructions: z.string().trim().max(4000, '系统提示词最多 4000 字').optional(),
  enableTimeTool: z.boolean().optional(),
});

export type AiTestChatInput = z.infer<typeof aiTestChatSchema>;
