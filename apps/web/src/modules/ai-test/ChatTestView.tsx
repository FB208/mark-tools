import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Clock,
  FileText,
  MessageSquare,
  Plus,
  Send,
  Square,
  Trash2,
  Wrench,
} from 'lucide-react';
import type {
  AiTestDoneResult,
  AiTestHistoryItem,
  AiTestSessionItem,
  AiTestStreamEvent,
} from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { useServiceCosts } from '@/lib/use-points';
import { PricingBadge } from '@/components/PricingBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/toast';

type DisplayItem =
  | { kind: 'user'; content: string }
  | { kind: 'assistant'; content: string; meta?: AiTestDoneResult }
  | { kind: 'tool_call'; callId: string; name: string; arguments: string }
  | { kind: 'tool_result'; callId: string; output: string };

/** 将后端 Redis 历史记录转换为前端渲染条目 */
function mapHistoryToDisplay(items: AiTestHistoryItem[]): DisplayItem[] {
  return items.map((item): DisplayItem => {
    if ('role' in item) {
      return item.role === 'user'
        ? { kind: 'user', content: item.content }
        : { kind: 'assistant', content: item.content };
    }
    if (item.type === 'function_call') {
      return {
        kind: 'tool_call',
        callId: item.call_id,
        name: item.name,
        arguments: item.arguments,
      };
    }
    return { kind: 'tool_result', callId: item.call_id, output: item.output };
  });
}

/** 管理员多会话流式对话测试视图 */
export function ChatTestView() {
  const { costMap } = useServiceCosts();
  const chatCost = costMap.get('ai_chat_test');

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DisplayItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [input, setInput] = useState('');
  const [instructions, setInstructions] = useState('');
  const [showInstructions, setShowInstructions] = useState(false);
  const [enableTimeTool, setEnableTimeTool] = useState(true);
  const [streaming, setStreaming] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const skipNextFetchRef = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const { data: sessionsData } = useQuery({
    queryKey: ['admin', 'ai-test', 'sessions'],
    queryFn: () => apiRequest<{ items: AiTestSessionItem[] }>('/api/admin/ai-test/sessions'),
  });

  const sessions = sessionsData?.items ?? [];

  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }
    if (skipNextFetchRef.current === activeSessionId) {
      skipNextFetchRef.current = null;
      return;
    }

    let cancelled = false;
    setLoadingHistory(true);
    apiRequest<{ items: AiTestHistoryItem[] }>(
      `/api/admin/ai-test/sessions/${encodeURIComponent(activeSessionId)}/messages`,
    )
      .then((res) => {
        if (!cancelled) {
          setMessages(mapHistoryToDisplay(res.items));
        }
      })
      .catch((err: Error) => {
        if (!cancelled) showToast(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSessionId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  const deleteMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiRequest(`/api/admin/ai-test/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      }),
    onSuccess: (_data, sessionId) => {
      if (activeSessionId === sessionId) {
        setActiveSessionId(null);
        setMessages([]);
      }
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ai-test', 'sessions'] });
      showToast('已删除会话');
    },
    onError: (err: Error) => showToast(err.message),
  });

  /** 切换当前选中的会话 */
  const handleSelectSession = (sessionId: string) => {
    if (streaming || sessionId === activeSessionId) return;
    setActiveSessionId(sessionId);
  };

  /** 新建空白对话 */
  const handleNewChat = () => {
    if (streaming) return;
    setActiveSessionId(null);
    setMessages([]);
  };

  /** 中止当前正在生成的流式响应 */
  const handleStop = () => {
    abortRef.current?.abort();
  };

  /** 向当前流式消息追加增量文本 */
  const appendAssistantDelta = (delta: string) => {
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.kind === 'assistant' && !last.meta) {
        return [...prev.slice(0, -1), { ...last, content: last.content + delta }];
      }
      return [...prev, { kind: 'assistant', content: delta }];
    });
  };

  /** 发送消息并消费 SSE 流式事件 */
  const handleSend = async () => {
    const text = input.trim();
    if (!text || streaming) return;

    const snapshot = messages;
    const controller = new AbortController();
    abortRef.current = controller;

    setInput('');
    setStreaming(true);
    setMessages((prev) => [...prev, { kind: 'user', content: text }]);

    let failed = false;

    try {
      const res = await fetch('/api/admin/ai-test/chat', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSessionId ?? undefined,
          message: text,
          instructions: instructions.trim() || undefined,
          enableTimeTool,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = (await res.json()) as { error?: string };
        throw new Error(errBody.error || `请求失败 (${res.status})`);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error('流式响应读取失败');
      }

      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const dataLine = frame
            .split('\n')
            .find((line) => line.startsWith('data:'));
          if (!dataLine) continue;

          const event = JSON.parse(dataLine.slice(5).trim()) as AiTestStreamEvent;
          if (event.type === 'delta') {
            appendAssistantDelta(event.text);
          } else if (event.type === 'tool_call') {
            setMessages((prev) => [
              ...prev,
              {
                kind: 'tool_call',
                callId: event.callId,
                name: event.name,
                arguments: event.arguments,
              },
            ]);
          } else if (event.type === 'tool_result') {
            setMessages((prev) => [
              ...prev,
              {
                kind: 'tool_result',
                callId: event.callId,
                output: event.output,
              },
            ]);
          } else if (event.type === 'session') {
            if (activeSessionId !== event.session.id) {
              skipNextFetchRef.current = event.session.id;
              setActiveSessionId(event.session.id);
            }
          } else if (event.type === 'done') {
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.kind === 'assistant') {
                return [
                  ...prev.slice(0, -1),
                  { ...last, content: last.content || event.result.text, meta: event.result },
                ];
              }
              return [...prev, { kind: 'assistant', content: event.result.text, meta: event.result }];
            });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'ai-test', 'sessions'] });
            void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
            void queryClient.invalidateQueries({ queryKey: ['points', 'logs'] });
          } else if (event.type === 'error') {
            failed = true;
            showToast(event.message);
          }
        }
      }
    } catch (err) {
      failed = true;
      if (!controller.signal.aborted) {
        showToast(err instanceof Error ? err.message : '发送失败');
      }
    } finally {
      if (failed) {
        setMessages(snapshot);
        setInput(text);
      }
      abortRef.current = null;
      setStreaming(false);
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-[224px_1fr] gap-4 flex-1 min-h-[520px] md:h-[calc(100vh-11rem)]">
      <aside className="mt-surface rounded-2xl p-3 flex flex-col gap-2.5 min-h-[160px] md:min-h-0 overflow-hidden">
        <Button size="sm" className="w-full h-9" disabled={streaming} onClick={handleNewChat}>
          <Plus className="w-3.5 h-3.5" />
          <span>新建对话</span>
        </Button>

        <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
          {sessions.length === 0 && (
            <div className="py-8 text-center text-xs text-[#707e76]">暂无会话</div>
          )}

          {sessions.map((item) => {
            const isActive = item.id === activeSessionId;
            return (
              <div
                key={item.id}
                onClick={() => handleSelectSession(item.id)}
                className={`group px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-xs transition cursor-pointer ${
                  isActive
                    ? 'bg-[#e8f1ec] text-[#0d6637] font-medium'
                    : 'text-[#0e1913] hover:bg-[#f4f5f4]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-70" />
                  <span className="truncate">{item.title}</span>
                </div>
                <button
                  type="button"
                  title="删除会话"
                  disabled={streaming || deleteMutation.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteMutation.mutate(item.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 text-[#707e76] hover:text-[#b83333] transition p-0.5 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </aside>

      <section className="mt-surface rounded-2xl flex flex-col overflow-hidden min-h-[420px] md:min-h-0">
        <div className="px-4 py-3 border-b border-[#0e1913]/[0.06] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            {chatCost?.model && (
              <span className="text-xs font-mono font-medium px-2.5 py-1 rounded-full bg-[#eff1ef] text-[#0e1913]">
                {chatCost.model}
                {chatCost.reasoningEffort ? ` · ${chatCost.reasoningEffort}` : ''}
              </span>
            )}
            {chatCost && <PricingBadge items={[chatCost]} align="left" />}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEnableTimeTool((v) => !v)}
              className={`h-7 px-2.5 rounded-full text-xs inline-flex items-center gap-1.5 border transition cursor-pointer ${
                enableTimeTool
                  ? 'bg-[#e8f1ec] text-[#0d6637] border-[#0d6637]/20 font-medium'
                  : 'bg-white text-[#505e56] border-[#0e1913]/10 hover:text-[#0e1913]'
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>时间工具</span>
            </button>
            <button
              type="button"
              onClick={() => setShowInstructions((v) => !v)}
              className={`h-7 px-2.5 rounded-full text-xs inline-flex items-center gap-1.5 border transition cursor-pointer ${
                showInstructions || instructions.trim()
                  ? 'bg-[#e8f1ec] text-[#0d6637] border-[#0d6637]/20 font-medium'
                  : 'bg-white text-[#505e56] border-[#0e1913]/10 hover:text-[#0e1913]'
              }`}
            >
              <FileText className="w-3 h-3" />
              <span>提示词</span>
            </button>
          </div>
        </div>

        {showInstructions && (
          <div className="px-4 py-2.5 border-b border-[#0e1913]/[0.06] bg-[#f9faf9]">
            <Input
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="系统提示词（可选）"
              className="h-8 text-xs"
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {loadingHistory && (
            <div className="py-10 text-center text-xs text-[#707e76]">加载中...</div>
          )}

          {!loadingHistory && messages.length === 0 && (
            <div className="h-full flex items-center justify-center text-xs text-[#707e76]">
              输入消息开始对话
            </div>
          )}

          {messages.map((item, idx) => {
            if (item.kind === 'user') {
              return (
                <div key={idx} className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 bg-[#0d6637] text-white text-sm whitespace-pre-wrap break-words">
                    {item.content}
                  </div>
                </div>
              );
            }

            if (item.kind === 'tool_call') {
              return (
                <div key={idx} className="flex justify-start">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#eff1ef] text-[#505e56] text-[11px] font-mono">
                    <Wrench className="w-3 h-3 text-[#0d6637]" />
                    <span>调用 {item.name}</span>
                  </div>
                </div>
              );
            }

            if (item.kind === 'tool_result') {
              return (
                <div key={idx} className="flex justify-start">
                  <div className="max-w-[82%] px-2.5 py-1.5 rounded-lg bg-[#f4f5f4] border border-[#0e1913]/[0.06] text-[#505e56] text-[11px] font-mono break-all">
                    {item.output}
                  </div>
                </div>
              );
            }

            return (
              <div key={idx} className="flex flex-col items-start gap-1">
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 bg-[#f4f5f4] text-[#0e1913] text-sm whitespace-pre-wrap break-words">
                  {item.content}
                </div>
                {item.meta && (
                  <div className="px-1 text-[11px] font-mono text-[#707e76]">
                    {item.meta.model} · 输入 {item.meta.usage.inputTokens} / 缓存{' '}
                    {item.meta.usage.cachedTokens} / 输出 {item.meta.usage.outputTokens} · -
                    {item.meta.pointsCost} 点
                  </div>
                )}
              </div>
            );
          })}

          {streaming && messages[messages.length - 1]?.kind !== 'assistant' && (
            <div className="flex justify-start">
              <div className="px-3.5 py-2 rounded-2xl bg-[#f4f5f4] text-xs text-[#707e76]">
                思考中...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        <div className="p-3 border-t border-[#0e1913]/[0.06] flex items-end gap-2">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="输入消息（Enter 发送，Shift + Enter 换行）"
            className="flex-1 resize-none rounded-xl border border-[#0e1913]/12 bg-white px-3 py-2 text-sm text-[#0e1913] placeholder:text-[#707e76] focus:outline-none focus:border-[#0d6637]"
          />

          {streaming ? (
            <Button
              type="button"
              variant="subtle"
              size="sm"
              className="h-10 px-3.5 shrink-0"
              onClick={handleStop}
            >
              <Square className="w-3.5 h-3.5" />
              <span>停止</span>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-10 px-4 shrink-0"
              disabled={!input.trim()}
              onClick={() => void handleSend()}
            >
              <Send className="w-3.5 h-3.5" />
              <span>发送</span>
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
