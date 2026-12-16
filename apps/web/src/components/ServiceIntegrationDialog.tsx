import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bot, Check, Copy, Terminal } from 'lucide-react';
import type { ApiKeyItem, ServiceCostItem } from '@mark-tools/shared';
import { apiRequest } from '@/lib/api';
import { useCurrentUser } from '@/lib/use-auth';
import { useServiceCosts } from '@/lib/use-points';
import { copyText } from '@/lib/utils';
import { PricingBadge } from '@/components/PricingBadge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { showToast } from '@/components/toast';

/** 接口或 MCP 工具的单个入参说明 */
export interface IntegrationParam {
  name: string;
  type: string;
  required?: boolean;
  defaultValue?: string;
  description: string;
}

/** 接口响应字段说明 */
export interface IntegrationField {
  name: string;
  type: string;
  description: string;
}

/** 单个 REST API 端点文档配置 */
export interface RestApiDoc {
  title: string;
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  params: IntegrationParam[];
  requestExample: Record<string, unknown>;
  responseExample: Record<string, unknown>;
  responseFields: IntegrationField[];
}

/** 单个 MCP 工具文档配置 */
export interface McpToolDoc {
  serverName?: string;
  endpointPath?: string;
  toolName: string;
  description: string;
  params: IntegrationParam[];
}

/** 全站通用服务接入文档配置 */
export interface ServiceIntegrationDoc {
  title: string;
  serviceKeys?: string[];
  mcp?: McpToolDoc;
  restApis?: RestApiDoc[];
}

interface ServiceIntegrationDialogProps {
  open: boolean;
  doc: ServiceIntegrationDoc | null;
  onClose: () => void;
  onNavigateKeys: () => void;
}

type IntegrationTab = 'mcp' | 'api';

/** 格式化入参的必填与默认值标记 */
function formatParamRequirement(param: IntegrationParam): string {
  if (param.required) return '必填';
  if (param.defaultValue) return `可选，默认 ${param.defaultValue}`;
  return '可选';
}

/** 生成发给 AI Agent 自动安装并调用远程 MCP 服务的完整提示词 */
function buildAgentInstallPrompt(origin: string, mcp: McpToolDoc, apiKey: string): string {
  const serverName = mcp.serverName ?? 'mark-tools';
  const endpointPath = mcp.endpointPath ?? '/api/mcp';
  const mcpUrl = `${origin}${endpointPath}`;
  const jsonConfig = JSON.stringify(
    {
      mcpServers: {
        [serverName]: {
          type: 'http',
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        },
      },
    },
    null,
    2,
  );
  const paramLines = mcp.params
    .map((p) => `- ${p.name}（${p.type}，${formatParamRequirement(p)}）：${p.description}`)
    .join('\n');

  return [
    `请帮我安装并配置名为「${serverName}」的远程 MCP 服务，配置完成后确认工具「${mcp.toolName}」已加载可用。`,
    '',
    '【连接信息】',
    `- 服务名称：${serverName}`,
    '- 传输协议：Streamable HTTP（远程 HTTP，非 stdio / 非旧版 SSE）',
    `- 端点地址：${mcpUrl}`,
    `- 鉴权请求头：Authorization: Bearer ${apiKey}`,
    '',
    '【参考配置】',
    '1. 通用 MCP JSON 配置（Cursor / Antigravity / VS Code 等）：',
    '```json',
    jsonConfig,
    '```',
    '',
    '2. Claude Code CLI 命令：',
    '```bash',
    `claude mcp add --transport http ${serverName} ${mcpUrl} --header "Authorization: Bearer ${apiKey}"`,
    '```',
    '',
    '【工具说明】',
    `- 工具名：${mcp.toolName}`,
    `- 用途：${mcp.description}`,
    '- 参数：',
    paramLines,
  ].join('\n');
}

/** 生成单条 REST API 的 curl 调用示例 */
function buildCurlSnippet(origin: string, api: RestApiDoc, apiKey: string): string {
  const url = `${origin}${api.path}`;
  return [
    `curl -X ${api.method} ${url} \\`,
    `  -H "Authorization: Bearer ${apiKey}" \\`,
    '  -H "Content-Type: application/json" \\',
    `  -d '${JSON.stringify(api.requestExample)}'`,
  ].join('\n');
}

/** 渲染紧凑参数说明表格 */
function ParamsTable({ params }: { params: IntegrationParam[] }) {
  return (
    <div className="rounded-xl border border-[#0e1913]/[0.08] overflow-hidden">
      <table className="w-full text-left text-xs border-collapse">
        <thead>
          <tr className="bg-[#f4f5f4] text-[#505e56] border-b border-[#0e1913]/[0.06]">
            <th className="py-2 px-3 font-medium">参数</th>
            <th className="py-2 px-3 font-medium">类型</th>
            <th className="py-2 px-3 font-medium">必填</th>
            <th className="py-2 px-3 font-medium">说明</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#0e1913]/[0.06] bg-white">
          {params.map((p) => (
            <tr key={p.name} className="align-top">
              <td className="py-2 px-3 font-mono text-[#0e1913] whitespace-nowrap">{p.name}</td>
              <td className="py-2 px-3 font-mono text-[#505e56] whitespace-nowrap">{p.type}</td>
              <td className="py-2 px-3 whitespace-nowrap">
                {p.required ? (
                  <span className="text-[#0d6637] font-medium">必填</span>
                ) : (
                  <span className="text-[#707e76]">
                    {p.defaultValue ? `默认 ${p.defaultValue}` : '可选'}
                  </span>
                )}
              </td>
              <td className="py-2 px-3 text-[#505e56] leading-relaxed">{p.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 全站统一服务接入文档弹窗（支持代入明文 API Key、默认 MCP 与 REST API 完整文档） */
export function ServiceIntegrationDialog({
  open,
  doc,
  onClose,
  onNavigateKeys,
}: ServiceIntegrationDialogProps) {
  const { data: user } = useCurrentUser();
  const { costMap } = useServiceCosts();

  const [activeTab, setActiveTab] = useState<IntegrationTab>('mcp');
  const [applyKey, setApplyKey] = useState(false);
  const [selectedKeyId, setSelectedKeyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: keysData } = useQuery({
    queryKey: ['api-keys'],
    queryFn: () => apiRequest<{ items: ApiKeyItem[] }>('/api/keys'),
    enabled: open && Boolean(user),
  });

  const availableKeys = (keysData?.items ?? []).filter(
    (item): item is ApiKeyItem & { key: string } => item.enabled && Boolean(item.key),
  );

  useEffect(() => {
    if (!open || !doc) return;
    setActiveTab(doc.mcp ? 'mcp' : 'api');
    setApplyKey(false);
    setCopiedId(null);
  }, [open, doc]);

  useEffect(() => {
    if (!applyKey) return;
    if (availableKeys.length === 0) {
      setApplyKey(false);
      setSelectedKeyId(null);
      return;
    }
    if (!availableKeys.some((item) => item.id === selectedKeyId)) {
      setSelectedKeyId(availableKeys[0].id);
    }
  }, [applyKey, availableKeys, selectedKeyId]);

  if (!doc) return null;

  const selectedKeyItem = availableKeys.find((item) => item.id === selectedKeyId) ?? availableKeys[0];
  const activeKey = applyKey && selectedKeyItem ? selectedKeyItem.key : 'mt_xxxx';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const pricingItems = (doc.serviceKeys ?? [])
    .map((k) => costMap.get(k))
    .filter((v): v is ServiceCostItem => Boolean(v));

  const hasMcp = Boolean(doc.mcp);
  const hasRestApi = Boolean(doc.restApis && doc.restApis.length > 0);

  /** 复制指定代码或提示词片段 */
  const handleCopy = async (id: string, content: string, toastMessage = '已复制') => {
    await copyText(content);
    setCopiedId(id);
    showToast(toastMessage);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1500);
  };

  /** 切换是否代入真实 API Key */
  const handleToggleApplyKey = (checked: boolean) => {
    setApplyKey(checked);
    if (checked && availableKeys.length > 0 && !availableKeys.some((k) => k.id === selectedKeyId)) {
      setSelectedKeyId(availableKeys[0].id);
    }
  };

  const mcpServerName = doc.mcp?.serverName ?? 'mark-tools';
  const mcpUrl = `${origin}${doc.mcp?.endpointPath ?? '/api/mcp'}`;
  const mcpJsonSnippet = doc.mcp
    ? JSON.stringify(
        {
          mcpServers: {
            [mcpServerName]: {
              type: 'http',
              url: mcpUrl,
              headers: {
                Authorization: `Bearer ${activeKey}`,
              },
            },
          },
        },
        null,
        2,
      )
    : '';
  const agentPrompt = doc.mcp ? buildAgentInstallPrompt(origin, doc.mcp, activeKey) : '';

  return (
    <Dialog open={open} title={`${doc.title} · 接入方式`} size="lg" onClose={onClose}>
      <div className="space-y-3.5">
        <div className="rounded-xl bg-[#f4f5f4] px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Switch
              checked={applyKey}
              disabled={!user || availableKeys.length === 0}
              onChange={handleToggleApplyKey}
              ariaLabel="代入 API Key"
            />
            <span className="text-xs font-medium text-[#0e1913]">代入 API Key</span>

            {!user && <span className="text-xs text-[#707e76]">登录后可选</span>}
            {user && availableKeys.length === 0 && (
              <span className="text-xs text-[#707e76]">暂无启用 Key</span>
            )}
            {user && availableKeys.length > 0 && applyKey && (
              <select
                value={selectedKeyItem?.id ?? ''}
                onChange={(e) => setSelectedKeyId(Number(e.target.value))}
                className="h-7 rounded-lg border border-[#0e1913]/12 bg-white px-2 text-xs text-[#0e1913] focus:outline-none focus:border-[#0d6637]"
              >
                {availableKeys.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.keyPrefix}...)
                  </option>
                ))}
              </select>
            )}
          </div>

          {pricingItems.length > 0 && <PricingBadge items={pricingItems} align="right" />}
        </div>

        {hasMcp && hasRestApi && (
          <div className="inline-flex items-center rounded-full bg-[#eff1ef] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('mcp')}
              className={`px-3.5 py-1 rounded-full inline-flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === 'mcp'
                  ? 'bg-white text-[#0e1913] shadow-xs'
                  : 'text-[#505e56] hover:text-[#0e1913]'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>MCP</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('api')}
              className={`px-3.5 py-1 rounded-full inline-flex items-center gap-1.5 transition cursor-pointer ${
                activeTab === 'api'
                  ? 'bg-white text-[#0e1913] shadow-xs'
                  : 'text-[#505e56] hover:text-[#0e1913]'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>REST API</span>
            </button>
          </div>
        )}

        <div className="max-h-[60vh] overflow-y-auto pr-1 space-y-4">
          {activeTab === 'mcp' && doc.mcp && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0e1913]">
                    发给 Agent 自动安装
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-3 text-xs"
                    onClick={() =>
                      void handleCopy('agent', agentPrompt, '已复制，可直接发给 Agent 安装')
                    }
                  >
                    {copiedId === 'agent' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === 'agent' ? '已复制' : '复制发给 Agent'}</span>
                  </Button>
                </div>
                <pre className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-[11px] leading-relaxed text-[#0e1913] max-h-44 overflow-auto whitespace-pre-wrap break-all">
                  {agentPrompt}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0e1913]">手动配置 JSON</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy('mcp-json', mcpJsonSnippet)}
                    className="text-xs text-[#0d6637] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedId === 'mcp-json' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === 'mcp-json' ? '已复制' : '复制'}</span>
                  </button>
                </div>
                <pre className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-[11px] text-[#0e1913] overflow-x-auto whitespace-pre">
                  {mcpJsonSnippet}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-[#0e1913]">工具参数</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-[#e8f1ec] text-[#0d6637]">
                    {doc.mcp.toolName}
                  </span>
                  <span className="text-xs text-[#707e76]">{doc.mcp.description}</span>
                </div>
                <ParamsTable params={doc.mcp.params} />
              </div>
            </>
          )}

          {activeTab === 'api' &&
            doc.restApis?.map((api, idx) => {
              const curlSnippet = buildCurlSnippet(origin, api, activeKey);
              const copyKey = `api-${idx}`;
              return (
                <div
                  key={`${api.method}-${api.path}`}
                  className="rounded-xl border border-[#0e1913]/[0.08] p-3.5 space-y-3 bg-white"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#e8f1ec] text-[#0d6637] shrink-0">
                        {api.method}
                      </span>
                      <span className="text-xs font-mono text-[#0e1913] truncate">
                        {origin}
                        {api.path}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-[#505e56]">{api.title}</span>
                  </div>

                  <div className="text-[11px] font-mono text-[#505e56] bg-[#f4f5f4] rounded-lg px-3 py-1.5 break-all">
                    Authorization: Bearer {activeKey}
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-[#0e1913]">请求参数</span>
                    <ParamsTable params={api.params} />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0e1913]">请求示例</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(copyKey, curlSnippet)}
                        className="text-xs text-[#0d6637] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === copyKey ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === copyKey ? '已复制' : '复制'}</span>
                      </button>
                    </div>
                    <pre className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-[11px] text-[#0e1913] overflow-x-auto whitespace-pre-wrap break-all">
                      {curlSnippet}
                    </pre>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold text-[#0e1913]">返回示例</span>
                    <pre className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-[11px] text-[#0e1913] overflow-x-auto whitespace-pre">
                      {JSON.stringify(api.responseExample, null, 2)}
                    </pre>
                    <div className="rounded-xl border border-[#0e1913]/[0.08] overflow-hidden">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-[#f4f5f4] text-[#505e56] border-b border-[#0e1913]/[0.06]">
                            <th className="py-1.5 px-3 font-medium">字段</th>
                            <th className="py-1.5 px-3 font-medium">类型</th>
                            <th className="py-1.5 px-3 font-medium">说明</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#0e1913]/[0.06] bg-white">
                          {api.responseFields.map((field) => (
                            <tr key={field.name}>
                              <td className="py-1.5 px-3 font-mono text-[#0e1913] whitespace-nowrap">
                                {field.name}
                              </td>
                              <td className="py-1.5 px-3 font-mono text-[#505e56] whitespace-nowrap">
                                {field.type}
                              </td>
                              <td className="py-1.5 px-3 text-[#505e56]">{field.description}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="subtle" size="sm" onClick={onClose}>
            关闭
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onClose();
              onNavigateKeys();
            }}
          >
            前往 API Key
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
