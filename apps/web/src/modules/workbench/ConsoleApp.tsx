import { useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/lib/api';
import { useCurrentUser } from '@/lib/use-auth';
import { TopNav, type NavKey } from './TopNav';
import { ApiKeysView } from '../api-keys/ApiKeysView';
import { UsersView } from '../users/UsersView';
import { ToastHost } from '@/components/toast';

function resolveTab(pathname: string): 'keys' | 'users' {
  return pathname.startsWith('/app/users') ? 'users' : 'keys';
}

function ConsoleContent() {
  const { data: user, isLoading } = useCurrentUser();
  const [tab, setTab] = useState<'keys' | 'users'>(() => resolveTab(window.location.pathname));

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
    const nextPath = key === 'users' ? '/app/users' : '/app/keys';
    window.history.pushState({}, '', nextPath);
    setTab(key);
  };

  if (isLoading || !user) {
    return <div className="min-h-screen flex items-center justify-center text-xs text-[#707e76]">加载中...</div>;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav active={tab} user={user} onNavigate={handleNavigate} />
      {tab === 'users' && user.role === 'admin' ? (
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
