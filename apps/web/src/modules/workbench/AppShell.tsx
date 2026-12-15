import { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/api';
import { useCurrentUser } from '@/lib/use-auth';
import { TopNav, type NavKey } from './TopNav';
import { WorkbenchView } from './WorkbenchView';
import { ApiKeysView } from '../api-keys/ApiKeysView';
import { BwgView } from '../bwg/BwgView';
import { BillingAdminView } from '../points/BillingAdminView';
import { PointsLogsView } from '../points/PointsLogsView';
import { UsersView } from '../users/UsersView';
import { ToastHost } from '@/components/toast';

const NAV_PATHS: Record<NavKey, string> = {
  home: '/',
  bwg: '/app/bwg',
  keys: '/app/keys',
  points: '/app/points',
  billing: '/app/billing',
  users: '/app/users',
};

const NAV_TITLES: Record<NavKey, string> = {
  home: 'Mark Tools · 工作台',
  bwg: 'Mark Tools · 搬瓦工流量',
  keys: 'Mark Tools · API Key',
  points: 'Mark Tools · 点数流水',
  billing: 'Mark Tools · 计费管理',
  users: 'Mark Tools · 用户管理',
};

/** 根据当前 URL 路径解析激活标签 */
function resolveNav(pathname: string): NavKey {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/app/bwg')) return 'bwg';
  if (pathname.startsWith('/app/points')) return 'points';
  if (pathname.startsWith('/app/billing')) return 'billing';
  if (pathname.startsWith('/app/users')) return 'users';
  if (pathname.startsWith('/app/keys') || pathname.startsWith('/app')) return 'keys';
  return 'home';
}

function AppShellContent() {
  const { data: user, isLoading } = useCurrentUser();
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
    if (active !== 'home' && !isLoading && !user) {
      window.location.href = '/login';
    }
  }, [active, isLoading, user]);

  const handleNavigate = (key: NavKey) => {
    if (key !== 'home' && !isLoading && !user) {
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
      return <WorkbenchView user={user} search={search} onNavigate={handleNavigate} />;
    }
    if (isLoading || !user) {
      return (
        <div className="flex-1 flex items-center justify-center text-xs text-[#707e76]">
          加载中...
        </div>
      );
    }
    if (active === 'bwg') return <BwgView />;
    if (active === 'points') return <PointsLogsView />;
    if (active === 'billing' && user.role === 'admin') return <BillingAdminView />;
    if (active === 'users' && user.role === 'admin') return <UsersView currentUserId={user.id} />;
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
