import { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/api';
import { useCurrentUser } from '@/lib/use-auth';
import { TopNav, type NavKey } from './TopNav';
import { WorkbenchView } from './WorkbenchView';
import { ApiKeysView } from '../api-keys/ApiKeysView';
import { BwgView } from '../bwg/BwgView';
import { HumanizeView } from '../humanize/HumanizeView';
import { PointsLogsView } from '../points/PointsLogsView';
import { SystemAdminView } from '../admin/SystemAdminView';
import { TestFeaturesView } from '../ai-test/TestFeaturesView';
import { ToastHost } from '@/components/toast';

const NAV_PATHS: Record<NavKey, string> = {
  home: '/',
  bwg: '/app/bwg',
  humanize: '/app/humanize',
  keys: '/app/keys',
  points: '/app/points',
  'test-chat': '/app/test/chat',
  'admin-users': '/app/admin/users',
  'admin-models': '/app/admin/models',
  'admin-billing': '/app/admin/billing',
};

const NAV_TITLES: Record<NavKey, string> = {
  home: 'Mark Tools · 工作台',
  bwg: 'Mark Tools · 搬瓦工流量',
  humanize: 'Mark Tools · 去AI味儿',
  keys: 'Mark Tools · API Key',
  points: 'Mark Tools · 点数流水',
  'test-chat': 'Mark Tools · 测试功能 · 对话测试',
  'admin-users': 'Mark Tools · 系统管理 · 用户管理',
  'admin-models': 'Mark Tools · 系统管理 · 模型管理',
  'admin-billing': 'Mark Tools · 系统管理 · 计费管理',
};

/** 根据当前 URL 路径解析激活页面 */
function resolveNav(pathname: string): NavKey {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/app/bwg')) return 'bwg';
  if (pathname.startsWith('/app/humanize')) return 'humanize';
  if (pathname.startsWith('/app/points')) return 'points';
  if (pathname.startsWith('/app/test')) return 'test-chat';
  if (pathname.startsWith('/app/admin/models')) return 'admin-models';
  if (pathname.startsWith('/app/admin/billing')) return 'admin-billing';
  if (pathname.startsWith('/app/admin')) return 'admin-users';
  if (pathname.startsWith('/app/keys') || pathname.startsWith('/app')) return 'keys';
  return 'home';
}

function AppShellContent() {
  const { data: user, isLoading, isError, refetch } = useCurrentUser();
  const [active, setActive] = useState<NavKey>(() => resolveNav(window.location.pathname));
  const [search, setSearch] = useState('');

  useEffect(() => {
    const onPopState = () => setActive(resolveNav(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    document.title = NAV_TITLES[active];
  }, [active]);

  useEffect(() => {
    if (active !== 'home' && user === null) {
      window.location.href = '/login';
    }
  }, [active, user]);

  const handleNavigate = (key: NavKey) => {
    if (key !== 'home' && user === null) {
      window.location.href = '/login';
      return;
    }
    const nextPath = NAV_PATHS[key];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setActive(key);
  };

  const renderContent = () => {
    if (active === 'home') {
      return <WorkbenchView search={search} onNavigate={handleNavigate} />;
    }
    if (isError) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center gap-2.5 text-xs text-[#707e76]">
          <span>服务连接失败</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="px-3 py-1.5 rounded-full bg-[#e8f1ec] text-[#0d6637] font-medium hover:bg-[#dce9e2] transition cursor-pointer"
          >
            重试
          </button>
        </div>
      );
    }
    if (isLoading || !user) {
      return (
        <div className="flex-1 flex items-center justify-center text-xs text-[#707e76]">
          加载中...
        </div>
      );
    }
    if (active === 'bwg') return <BwgView />;
    if (active === 'humanize') return <HumanizeView onNavigate={handleNavigate} />;
    if (active === 'points') return <PointsLogsView />;
    if (active === 'test-chat') {
      if (user.role !== 'admin') {
        return <WorkbenchView search={search} onNavigate={handleNavigate} />;
      }
      return <TestFeaturesView active={active} onNavigate={handleNavigate} />;
    }
    if (active === 'admin-users' || active === 'admin-models' || active === 'admin-billing') {
      if (user.role !== 'admin') {
        return <WorkbenchView search={search} onNavigate={handleNavigate} />;
      }
      return (
        <SystemAdminView
          active={active}
          currentUserId={user.id}
          onNavigate={handleNavigate}
        />
      );
    }
    return <ApiKeysView />;
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav
        active={active}
        user={user}
        search={active === 'home' ? search : undefined}
        onSearchChange={active === 'home' ? setSearch : undefined}
        onNavigate={handleNavigate}
      />
      {renderContent()}
      <ToastHost />
    </div>
  );
}

/** 统一持久化应用外壳（工作台与 /app/* 无刷新丝滑切换） */
export function AppShell() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppShellContent />
    </QueryClientProvider>
  );
}
