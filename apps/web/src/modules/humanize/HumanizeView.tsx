import { useEffect, useRef, useState } from 'react';
import { Check, Code2, Copy, Eraser, Sparkles, Square } from 'lucide-react';
import {
  HUMANIZE_STYLES,
  HUMANIZE_STYLE_LABELS,
  type HumanizeResult,
  type HumanizeStreamEvent,
  type HumanizeStyle,
} from '@mark-tools/shared';
import { queryClient } from '@/lib/api';
import { useServiceCosts } from '@/lib/use-points';
import { copyText } from '@/lib/utils';
import type { NavKey } from '../workbench/TopNav';
import { PricingBadge } from '@/components/PricingBadge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/toast';

const MAX_TEXT_LENGTH = 30000;

interface HumanizeViewProps {
  onNavigate: (key: NavKey) => void;
}

/** 去 AI 味儿工作台工具视图（流式改写 + API/MCP 接入弹窗） */
export function HumanizeView({ onNavigate }: HumanizeViewProps) {
  const { costMap } = useServiceCosts();
  const serviceCost = costMap.get('humanize_text');

  const [style, setStyle] = useState<HumanizeStyle>('natural');
  const [text, setText] = useState('');
  const [requirement, setRequirement] = useState('');
  const [output, setOutput] = useState('');
  const [meta, setMeta] = useState<HumanizeResult | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  /** 中止当前流式改写 */
  const handleStop = () => {
    abortRef.current?.abort();
  };

  /** 清空输入与结果 */
  const handleClear = () => {
    if (streaming) return;
    setText('');
    setRequirement('');
    setOutput('');
    setMeta(null);
  };

  /** 复制改写结果 */
  const handleCopyOutput = async () => {
    if (!output) return;
    await copyText(output);
    setCopied(true);
    showToast('已复制');
    window.setTimeout(() => setCopied(false), 1500);
  };

  /** 复制接入示例片段 */
  const handleCopySnippet = async (content: string) => {
    await copyText(content);
    showToast('已复制');
  };

  /** 发起流式去 AI 味儿请求并消费 SSE 事件 */
  const handleSubmit = async () => {
    const trimmed = text.trim();
    if (!trimmed || streaming) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setOutput('');
    setMeta(null);

    try {
      const res = await fetch('/api/humanize/stream', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          style,
          requirement: requirement.trim() || undefined,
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

          const event = JSON.parse(dataLine.slice(5).trim()) as HumanizeStreamEvent;
          if (event.type === 'delta') {
            setOutput((prev) => prev + event.text);
          } else if (event.type === 'done') {
            setOutput((prev) => prev || event.result.text);
            setMeta(event.result);
            void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
            void queryClient.invalidateQueries({ queryKey: ['points', 'logs'] });
          } else if (event.type === 'error') {
            showToast(event.message);
          }
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        showToast(err instanceof Error ? err.message : '改写失败');
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const apiSnippet = `curl -X POST ${origin}/api/v1/humanize \\
  -H "Authorization: Bearer mt_xxxx" \\
  -H "Content-Type: application/json" \\
  -d '{"text": "待改写文本", "style": "natural"}'`;

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        'mark-tools': {
          url: `${origin}/api/mcp`,
          headers: {
            Authorization: 'Bearer mt_xxxx',
          },
        },
      },
    },
    null,
    2,
  );

  return (
    <>
      <main className="max-w-5xl w-full mx-auto px-6 pt-4 pb-12 space-y-5 flex-1 flex flex-col">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">去AI味儿</h2>
            {serviceCost?.model && (
              <span className="text-xs font-mono font-medium px-2.5 py-1 rounded-full bg-[#eff1ef] text-[#0e1913]">
                {serviceCost.model}
                {serviceCost.reasoningEffort ? ` · ${serviceCost.reasoningEffort}` : ''}
              </span>
            )}
            {serviceCost && <PricingBadge items={[serviceCost]} align="left" />}
          </div>

          <Button
            type="button"
            variant="subtle"
            size="sm"
            className="h-9 px-3.5"
            onClick={() => setGuideOpen(true)}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>接入</span>
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1 min-h-[480px]">
          <section className="mt-surface rounded-2xl flex flex-col overflow-hidden min-h-[360px]">
            <div className="px-4 py-3 border-b border-[#0e1913]/[0.06] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {HUMANIZE_STYLES.map((item) => {
                  const isActive = item === style;
                  return (
                    <button
                      key={item}
                      type="button"
                      disabled={streaming}
                      onClick={() => setStyle(item)}
                      className={`h-7 px-2.5 rounded-full text-xs border transition cursor-pointer disabled:opacity-50 ${
                        isActive
                          ? 'bg-[#e8f1ec] text-[#0d6637] border-[#0d6637]/20 font-medium'
                          : 'bg-white text-[#505e56] border-[#0e1913]/10 hover:text-[#0e1913]'
                      }`}
                    >
                      {HUMANIZE_STYLE_LABELS[item]}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] font-mono text-[#707e76]">
                {text.length} / {MAX_TEXT_LENGTH}
              </span>
            </div>

            <textarea
              value={text}
              maxLength={MAX_TEXT_LENGTH}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder="粘贴待改写文本（Ctrl + Enter 提交）"
              className="flex-1 w-full resize-none bg-transparent px-4 py-3.5 text-sm leading-relaxed text-[#0e1913] placeholder:text-[#707e76] focus:outline-none min-h-[240px]"
            />

            <div className="p-3 border-t border-[#0e1913]/[0.06] flex items-center gap-2">
              <Input
                value={requirement}
                maxLength={500}
                disabled={streaming}
                onChange={(e) => setRequirement(e.target.value)}
                placeholder="补充要求（可选）"
                className="h-9 text-xs flex-1"
              />
              <Button
                type="button"
                variant="subtle"
                size="sm"
                className="h-9 px-3 shrink-0"
                disabled={streaming || (!text && !requirement && !output)}
                onClick={handleClear}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>清空</span>
              </Button>
              {streaming ? (
                <Button
                  type="button"
                  variant="subtle"
                  size="sm"
                  className="h-9 px-3.5 shrink-0"
                  onClick={handleStop}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>停止</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="h-9 px-4 shrink-0"
                  disabled={!text.trim()}
                  onClick={() => void handleSubmit()}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>开始改写</span>
                </Button>
              )}
            </div>
          </section>

          <section className="mt-surface rounded-2xl flex flex-col overflow-hidden min-h-[360px]">
            <div className="px-4 py-3 border-b border-[#0e1913]/[0.06] flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#0e1913]">改写结果</span>
              <Button
                type="button"
                variant="subtle"
                size="sm"
                className="h-7 px-2.5 text-xs"
                disabled={!output}
                onClick={() => void handleCopyOutput()}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#0d6637]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? '已复制' : '复制'}</span>
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3.5 text-sm leading-relaxed text-[#0e1913] whitespace-pre-wrap break-words">
              {output ? (
                output
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-[#707e76]">
                  {streaming ? '改写中...' : '等待改写'}
                </div>
              )}
            </div>

            {meta && (
              <div className="px-4 py-2.5 border-t border-[#0e1913]/[0.06] text-[11px] font-mono text-[#707e76] flex items-center justify-between gap-2 flex-wrap">
                <span>
                  {meta.model} · 输入 {meta.usage.inputTokens} / 缓存 {meta.usage.cachedTokens} / 输出{' '}
                  {meta.usage.outputTokens}
                </span>
                <span className="text-[#0e1913] font-medium">-{meta.pointsCost} 点</span>
              </div>
            )}
          </section>
        </div>
      </main>

      <Dialog open={guideOpen} title="接入方式" onClose={() => setGuideOpen(false)}>
        <div className="space-y-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0e1913]">REST API</span>
              <button
                type="button"
                onClick={() => void handleCopySnippet(apiSnippet)}
                className="text-xs text-[#0d6637] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>复制</span>
              </button>
            </div>
            <pre className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-[11px] text-[#0e1913] overflow-x-auto whitespace-pre-wrap break-all">
              {apiSnippet}
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0e1913]">MCP · humanize_text</span>
              <button
                type="button"
                onClick={() => void handleCopySnippet(mcpSnippet)}
                className="text-xs text-[#0d6637] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>复制</span>
              </button>
            </div>
            <pre className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-[11px] text-[#0e1913] overflow-x-auto whitespace-pre">
              {mcpSnippet}
            </pre>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="subtle" size="sm" onClick={() => setGuideOpen(false)}>
              关闭
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setGuideOpen(false);
                onNavigate('keys');
              }}
            >
              前往 API Key
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
