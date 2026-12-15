import { useState } from 'react';
import { Activity, ArrowUpRight, Coins, KeyRound, Mail, SlidersHorizontal, Users } from 'lucide-react';
import type { ServiceCostItem, UserInfo } from '@mark-tools/shared';
import { useServiceCosts } from '@/lib/use-points';
import { WORKBENCH_MODULES, type WorkbenchModuleItem } from '@/lib/registry';
import type { NavKey } from './TopNav';
import { PricingBadge } from '@/components/PricingBadge';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const ICON_MAP = {
  mail: Mail,
  key: KeyRound,
  users: Users,
  activity: Activity,
  billing: SlidersHorizontal,
  points: Coins,
};

const HREF_TO_NAV: Record<string, NavKey> = {
  '/': 'home',
  '/app/bwg': 'bwg',
  '/app/keys': 'keys',
  '/app/points': 'points',
  '/app/billing': 'billing',
  '/app/users': 'users',
};

interface WorkbenchViewProps {
  user: UserInfo | null | undefined;
  search: string;
  onNavigate: (key: NavKey) => void;
}

/** 工作台首页内容视图（与其他标签共享持久化顶栏） */
export function WorkbenchView({ user, search, onNavigate }: WorkbenchViewProps) {
  const { costMap } = useServiceCosts();
  const [selectedService, setSelectedService] = useState<WorkbenchModuleItem | null>(null);

  const keyword = search.trim().toLowerCase();
  const visibleModules = WORKBENCH_MODULES.filter((m) => {
    if (m.adminOnly && user?.role !== 'admin') return false;
    if (!keyword) return true;
    return m.name.toLowerCase().includes(keyword) || (m.endpoint?.toLowerCase().includes(keyword) ?? false);
  });

  const serviceItems = visibleModules.filter((m) => m.group === 'service');
  const systemItems = visibleModules.filter((m) => m.group === 'system');

  const handleCardClick = (item: WorkbenchModuleItem) => {
    if (item.href) {
      const targetKey = HREF_TO_NAV[item.href];
      if (targetKey) {
        onNavigate(targetKey);
        return;
      }
      window.location.href = item.href;
      return;
    }
    setSelectedService(item);
  };

  return (
    <>
      <main className="max-w-5xl w-full mx-auto px-6 pt-4 pb-12 space-y-8 flex-1">
        {serviceItems.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">基础服务</h2>
                <span className="text-xs text-[#707e76]">{serviceItems.length} 项 API</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('keys')}
                className="text-xs text-[#0d6637] hover:underline font-medium cursor-pointer"
              >
                管理 API Key →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {serviceItems.map((item, idx) => {
                const Icon = ICON_MAP[item.icon];
                const pricingItems = (item.serviceKeys ?? [])
                  .map((k) => costMap.get(k))
                  .filter((v): v is ServiceCostItem => Boolean(v));
                return (
                  <div
                    key={item.id}
                    onClick={() => handleCardClick(item)}
                    style={{ ['--i' as string]: idx }}
                    className="stagger-item relative hover:z-20 mt-surface mt-card-interactive rounded-2xl p-[18px] cursor-pointer flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="mt-card-icon w-10 h-10 rounded-xl bg-[#e8f1ec] text-[#0d6637] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="text-[15px] font-semibold text-[#0e1913] flex items-center gap-2">
                          <span>{item.name}</span>
                          <span className="text-xs font-normal px-2 py-0.5 rounded-md bg-[#e3eae4] text-[#0d6637]">
                            {item.status}
                          </span>
                        </div>
                        {item.endpoint && (
                          <div className="text-xs font-mono text-[#707e76] truncate">{item.endpoint}</div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <PricingBadge items={pricingItems} align="right" />
                      <ArrowUpRight className="mt-card-arrow w-4 h-4 text-[#707e76]" />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {serviceItems.length > 0 && systemItems.length > 0 && (
          <div className="h-px bg-[#0e1913]/[0.07]" />
        )}

        {systemItems.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">系统</h2>
              <span className="text-xs text-[#707e76]">{systemItems.length} 项</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {systemItems.map((item, idx) => {
                const Icon = ICON_MAP[item.icon];
                return (
                  <div
                    key={item.id}
                    onClick={() => handleCardClick(item)}
                    style={{ ['--i' as string]: idx + serviceItems.length }}
                    className="stagger-item mt-surface mt-card-interactive rounded-2xl p-[18px] cursor-pointer flex flex-col justify-between gap-7"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="mt-card-icon w-8 h-8 rounded-xl bg-[#eff1ef] text-[#0e1913] flex items-center justify-center">
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="text-[15px] font-semibold text-[#0e1913]">{item.name}</span>
                      </div>
                      <ArrowUpRight className="mt-card-arrow w-4 h-4 text-[#707e76]" />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs px-2 py-0.5 rounded-md bg-[#eff1ef] text-[#505e56]">
                        {item.badge}
                      </span>
                      <span className="text-xs text-[#707e76] flex items-center gap-1.5">
                        <span className="status-pulse w-1.5 h-1.5 rounded-full bg-[#0d6637]" />
                        {item.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {visibleModules.length === 0 && (
          <div className="mt-surface rounded-2xl p-10 text-center text-xs text-[#707e76]">
            无匹配功能
          </div>
        )}
      </main>

      <Dialog
        open={Boolean(selectedService)}
        title={selectedService?.name ?? ''}
        onClose={() => setSelectedService(null)}
      >
        <div className="space-y-2.5">
          {selectedService?.serviceKeys && (
            <div className="flex items-center justify-end">
              <PricingBadge
                items={selectedService.serviceKeys
                  .map((k) => costMap.get(k))
                  .filter((v): v is ServiceCostItem => Boolean(v))}
                align="right"
              />
            </div>
          )}
          {selectedService?.endpoint && (
            <div className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-xs text-[#0e1913] space-y-1">
              <div className="text-[#0d6637] font-semibold">{selectedService.endpoint}</div>
              <div className="text-[#505e56]">Authorization: Bearer mt_xxxx</div>
              <div className="text-[#505e56]">{`{"email": "user@example.com"}`}</div>
            </div>
          )}
          {selectedService?.verifyEndpoint && (
            <div className="bg-[#f4f5f4] rounded-xl p-3 font-mono text-xs text-[#0e1913] space-y-1">
              <div className="text-[#0d6637] font-semibold">{selectedService.verifyEndpoint}</div>
              <div className="text-[#505e56]">{`{"email": "user@example.com", "code": "123456"}`}</div>
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="subtle" size="sm" onClick={() => setSelectedService(null)}>
            关闭
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setSelectedService(null);
              onNavigate('keys');
            }}
          >
            前往 API Key
          </Button>
        </div>
      </Dialog>
    </>
  );
}
