import { MessageSquare } from 'lucide-react';
import type { NavKey } from '../workbench/TopNav';
import { ChatTestView } from './ChatTestView';

export type TestNavKey = 'test-chat';

/** 测试功能二级清单（后续测试模块统一在此注册） */
const TEST_TABS: { key: TestNavKey; label: string; icon: typeof MessageSquare }[] = [
  { key: 'test-chat', label: '对话测试', icon: MessageSquare },
];

interface TestFeaturesViewProps {
  active: TestNavKey;
  onNavigate: (key: NavKey) => void;
}

/** 管理员测试功能分区视图 */
export function TestFeaturesView({ active, onNavigate }: TestFeaturesViewProps) {
  return (
    <main className="max-w-5xl w-full mx-auto px-6 pt-4 pb-8 space-y-4 flex-1 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight text-[#0e1913]">测试功能</h2>

        <div className="mt-glass-pill rounded-full p-1 inline-flex items-center gap-0.5 text-xs font-medium">
          {TEST_TABS.map((tab) => {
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

      {active === 'test-chat' && <ChatTestView />}
    </main>
  );
}
