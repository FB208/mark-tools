import { Cpu, SlidersHorizontal, Users } from 'lucide-react';
import type { NavKey } from '../workbench/TopNav';
import { UsersView } from '../users/UsersView';
import { AiModelsAdminView } from '../points/AiModelsAdminView';
import { BillingAdminView } from '../points/BillingAdminView';

export type AdminNavKey = 'admin-users' | 'admin-models' | 'admin-billing';

/** 系统管理二级功能清单（后续管理员功能统一在此注册） */
const ADMIN_TABS: { key: AdminNavKey; label: string; icon: typeof Users }[] = [
  { key: 'admin-users', label: '用户管理', icon: Users },
  { key: 'admin-models', label: '模型管理', icon: Cpu },
  { key: 'admin-billing', label: '计费管理', icon: SlidersHorizontal },
];

interface SystemAdminViewProps {
  active: AdminNavKey;
  currentUserId: number;
  onNavigate: (key: NavKey) => void;
}

/** 管理员系统管理分区视图（统一承载所有后台管理模块） */
export function SystemAdminView({ active, currentUserId, onNavigate }: SystemAdminViewProps) {
  return (
    <main className="max-w-4xl w-full mx-auto px-6 pt-4 pb-12 space-y-5 flex-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">系统管理</h2>

        <div className="mt-glass-pill rounded-full p-1 inline-flex items-center gap-0.5 text-xs font-medium">
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.key === active;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onNavigate(tab.key)}
                className={`px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isActive
                    ? 'bg-white text-[#0e1913] shadow-xs'
                    : 'text-[#505e56] hover:text-[#0e1913]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {active === 'admin-users' && <UsersView currentUserId={currentUserId} />}
      {active === 'admin-models' && <AiModelsAdminView />}
      {active === 'admin-billing' && <BillingAdminView />}
    </main>
  );
}
