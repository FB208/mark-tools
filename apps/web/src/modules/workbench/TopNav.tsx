import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KeyRound, LayoutGrid, LogOut, Search, Users, X } from 'lucide-react';
import type { UserInfo } from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { showToast } from '@/components/toast';

export type NavKey = 'home' | 'keys' | 'users';

interface TopNavProps {
  active: NavKey;
  user: UserInfo | null | undefined;
  search?: string;
  onSearchChange?: (value: string) => void;
  onNavigate?: (key: NavKey) => void;
}

/** 持久化毛玻璃滑动胶囊顶栏 */
export function TopNav({ active, user, search, onSearchChange, onNavigate }: TopNavProps) {
  const navRef = useRef<HTMLElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  const items: { key: NavKey; label: string; href: string; icon: typeof LayoutGrid; show: boolean }[] = [
    { key: 'home', label: '工作台', href: '/', icon: LayoutGrid, show: true },
    { key: 'keys', label: 'API Key', href: '/app/keys', icon: KeyRound, show: true },
    { key: 'users', label: '用户管理', href: '/app/users', icon: Users, show: user?.role === 'admin' },
  ];

  const syncIndicator = () => {
    const nav = navRef.current;
    if (!nav) return;
    const target = nav.querySelector<HTMLElement>(`[data-nav="${active}"]`);
    if (!target) return;
    setIndicator({ left: target.offsetLeft - 4, width: target.offsetWidth });
  };

  useLayoutEffect(syncIndicator, [active, user?.role]);
  useEffect(() => {
    window.addEventListener('resize', syncIndicator);
    return () => window.removeEventListener('resize', syncIndicator);
  }, [active, user?.role]);

  const handleNavClick = (key: NavKey, href: string) => {
    if (onNavigate) {
      onNavigate(key);
      return;
    }
    window.location.href = href;
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    queryClient.setQueryData(['auth', 'me'], null);
    showToast('已退出登录');
    if (window.location.pathname.startsWith('/app')) {
      window.location.href = '/login';
    }
  };

  return (
    <header className="sticky top-0 z-20 px-6 h-16 flex items-center justify-between gap-4 max-w-5xl w-full mx-auto">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => handleNavClick('home', '/')}
          className="flex items-center gap-2 cursor-pointer group"
        >
          <span className="relative w-7 h-7 rounded-lg bg-[#0e1913] text-white flex items-center justify-center text-sm font-bold tracking-tight transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
            M
            <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] absolute -right-0.5 -bottom-0.5 ring-2 ring-[#f4f5f4]" />
          </span>
        </button>

        <nav
          ref={navRef}
          className="mt-glass-pill rounded-full p-1 flex items-center gap-0.5 text-xs font-medium relative"
        >
          {indicator.width > 0 && (
            <div
              className="mt-nav-indicator"
              style={{ width: indicator.width, transform: `translateX(${indicator.left}px)` }}
            />
          )}
          {items
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon;
              const isActive = item.key === active;
              return (
                <button
                  key={item.key}
                  type="button"
                  data-nav={item.key}
                  onClick={() => handleNavClick(item.key, item.href)}
                  className={`relative z-10 px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isActive ? 'text-[#0e1913]' : 'text-[#505e56] hover:text-[#0e1913]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
        </nav>
      </div>

      <div className="flex items-center gap-2.5">
        {onSearchChange && (
          <div className="relative hidden sm:block">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#707e76]" />
            <input
              value={search ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="搜索功能"
              className="mt-glass-pill h-8 w-40 focus:w-52 pl-8 pr-7 rounded-full text-xs text-[#0e1913] placeholder:text-[#707e76] focus:outline-none focus:border-[#0d6637]/40 transition-all duration-200"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#707e76] hover:text-[#0e1913] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {user ? (
          <div className="flex items-center gap-1.5">
            <div className="mt-glass-pill h-8 px-3 rounded-full text-xs font-medium text-[#0e1913] flex items-center gap-2">
              <span className="w-4 h-4 rounded-full bg-[#0d6637] text-white text-[10px] flex items-center justify-center font-semibold uppercase">
                {user.username[0]}
              </span>
              <span>{user.username}</span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="退出登录"
              className="mt-glass-pill h-8 w-8 rounded-full flex items-center justify-center text-[#505e56] hover:text-[#0e1913] cursor-pointer transition active:scale-95"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <a
            href="/login"
            className="mt-btn-primary h-8 px-4 rounded-full text-xs font-medium inline-flex items-center"
          >
            登录
          </a>
        )}
      </div>
    </header>
  );
}
