import { useQuery } from '@tanstack/react-query';
import type { PointLogItem } from '@mark-tools/shared';
import { apiRequest } from '@/lib/api';
import { useServiceCosts } from '@/lib/use-points';

/** 当前用户点数余额与变动流水视图 */
export function PointsLogsView() {
  const { costMap } = useServiceCosts();
  const { data, isLoading } = useQuery({
    queryKey: ['points', 'logs'],
    queryFn: () => apiRequest<{ points: number; items: PointLogItem[] }>('/api/points/logs'),
  });

  const points = data?.points ?? 0;
  const items = data?.items ?? [];

  return (
    <main className="max-w-4xl w-full mx-auto px-6 pt-4 pb-12 space-y-5">
      <div className="mt-surface rounded-2xl p-5 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-[#707e76]">当前点数余额</div>
          <div
            className={`text-3xl font-bold font-mono tracking-tight ${
              points <= 0 ? 'text-[#b83333]' : 'text-[#0e1913]'
            }`}
          >
            {points}
            <span className="text-sm font-normal text-[#707e76] ml-1.5">点</span>
          </div>
        </div>
        <span className="text-xs text-[#707e76]">{items.length} 条记录</span>
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight text-[#0e1913]">点数流水</h2>

        <div className="mt-surface rounded-2xl overflow-hidden divide-y divide-[#0e1913]/[0.06]">
          {isLoading && <div className="p-8 text-center text-xs text-[#707e76]">加载中...</div>}

          {!isLoading && items.length === 0 && (
            <div className="p-8 text-center text-xs text-[#707e76]">暂无流水记录</div>
          )}

          {items.map((log, idx) => {
            const serviceName = log.serviceKey
              ? costMap.get(log.serviceKey)?.name ?? log.serviceKey
              : log.delta > 0
                ? '点数充值'
                : '点数调整';

            return (
              <div
                key={log.id}
                style={{ ['--i' as string]: idx }}
                className="stagger-item px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-[#f9faf9] transition-colors"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[#0e1913]">{serviceName}</span>
                    {log.remark && (
                      <span className="text-xs text-[#707e76] truncate">{log.remark}</span>
                    )}
                  </div>
                  <div className="text-xs text-[#707e76]">
                    {new Date(log.createdAt).toLocaleString('zh-CN')}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`text-sm font-semibold font-mono ${
                      log.delta > 0 ? 'text-[#0d6637]' : 'text-[#0e1913]'
                    }`}
                  >
                    {log.delta > 0 ? `+${log.delta}` : log.delta}
                  </div>
                  <div className="text-xs font-mono text-[#707e76]">余额 {log.balanceAfter}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
