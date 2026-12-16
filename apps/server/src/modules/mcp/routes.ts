import { Hono } from 'hono';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { HUMANIZE_STYLES } from '@mark-tools/shared';
import { AppError } from '../../core/errors';
import { apiKeyAuth, type ApiKeyEnv } from '../../core/middleware/api-key-auth';
import { humanizeText } from '../humanize/service';

/** 向当前请求的无状态 MCP 实例注册全站暴露工具 */
function registerMcpTools(server: McpServer, userId: number, signal: AbortSignal): void {
  server.registerTool(
    'humanize_text',
    {
      description: '改写文本，去除 AI 写作痕迹，使其表达更自然像人类所写。',
      inputSchema: {
        text: z
          .string()
          .trim()
          .min(1, '请输入待改写文本')
          .max(30000, '文本长度不能超过 30000 字')
          .describe('待改写的原始文本'),
        style: z
          .enum(HUMANIZE_STYLES)
          .default('natural')
          .describe('改写风格：natural(自然通用)、casual(口语轻松)、professional(专业干练)、media(自媒体/微信公众号，允许调整文案、翻译与表达方式)'),
        requirement: z
          .string()
          .trim()
          .max(500, '补充要求不能超过 500 字')
          .optional()
          .describe('可选的额外改写要求'),
      },
    },
    async ({ text, style, requirement }) => {
      try {
        const result = await humanizeText({
          userId,
          text,
          style,
          requirement: requirement || undefined,
          remark: '去AI味儿 [MCP]',
          signal,
        });
        return {
          content: [{ type: 'text', text: result.text }],
        };
      } catch (err) {
        const message =
          err instanceof AppError
            ? err.message
            : err instanceof Error
              ? err.message
              : '工具调用失败';
        return {
          isError: true,
          content: [{ type: 'text', text: message }],
        };
      }
    },
  );
}

/** 全站统一无状态 Streamable HTTP MCP 路由（/api/mcp） */
export const mcpRoutes = new Hono<ApiKeyEnv>();

mcpRoutes.use('*', apiKeyAuth);

mcpRoutes.all('/', async (c) => {
  const apiKey = c.get('apiKey');
  const server = new McpServer({
    name: 'mark-tools',
    version: '1.0.0',
  });

  registerMcpTools(server, apiKey.userId, c.req.raw.signal);

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  await server.connect(transport);
  return transport.handleRequest(c.req.raw);
});
