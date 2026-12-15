import { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/api';
import { useCurrentUser } from '@/lib/use-auth';
import { TopNav, type NavKey } from './TopNav';
import { ApiKeysView } from '../api-keys/ApiKeysView';
import { BwgView } from '../bwg/BwgView';
import { BillingAdminView } from '../points/BillingAdminView';
import { PointsLogsView } from '../points/PointsLogsView';
import { UsersView } from '../users/UsersView';
import { ToastHost } from '@/components/toast';

type ConsoleTab = 'bwg' | 'keys' | 'points' | 'billing' | 'users';

function resolveTab(pathname: string): ConsoleTab {
  if (pathname.startsWith('/app/bwg')) return 'bwg';
  if (pathname.startsWith('/app/points')) return 'points';
  if (pathname.startsWith('/app/billing')) return 'billing';
  if (pathname.startsWith('/app/users')) return 'users';
  return 'keys';
}

function ConsoleContent() {
  const { data: user, isLoading } = useCurrentUser();
  const [tab, setTab] = useState<ConsoleTab>(() => resolveTab(window.location.pathname));

  useEffect(() => {
    const onPopState = () => setTab(resolveTab(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!isLoading && !user) {
      window.location.href = '/login';
    }
  }, [isLoading, user]);

  const handleNavigate = (key: NavKey) => {
    if (key === 'home') {
      window.location.href = '/';
      return;
    }
    const pathMap: Record<ConsoleTab, string> = {
      bwg: '/app/bwg',
      keys: '/app/keys',
      points: '/app/points',
      billing: '/app/billing',
      users: '/app/users',
    };
    window.history.pushState({}, '', pathMap[key]);
    setTab(key);
  };

  if (isLoading || !user) {
    return <div className="min-h-screen flex items-center justify-center text-xs text-[#707e76]">加载中...</div>;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav active={tab} user={user} onNavigate={handleNavigate} />
      {tab === 'bwg' ? (
        <BwgView />
      ) : tab === 'points' ? (
        <PointsLogsView />
      ) : tab === 'billing' && user.role === 'admin' ? (
        <BillingAdminView />
      ) : tab === 'users' && user.role === 'admin' ? (
        <UsersView currentUserId={user.id} />
      ) : (
        <ApiKeysView />
      )}
      <ToastHost />
    </div>
  );
}

/** 登录后管理与工具 SPA 外壳（/app/*） */
export function ConsoleApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <ConsoleContent />
    </QueryClientProvider>
  );
}
