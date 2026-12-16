import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  ChevronDown,
  Coins,
  FlaskConical,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { UserInfo } from '@mark-tools/shared';
import { apiRequest, queryClient } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { showToast } from '@/components/toast';

export type NavKey =
  | 'home'
  | 'bwg'
  | 'humanize'
  | 'keys'
  | 'points'
  | 'test-chat'
  | 'admin-users'
  | 'admin-models'
  | 'admin-billing';

type TopTabKey = 'home' | 'keys' | 'test' | 'admin';

interface TopNavProps {
  active: NavKey;
  user: UserInfo | null | undefined;
  search?: string;
  onSearchChange?: (value: string) => void;
  onNavigate?: (key: NavKey) => void;
}

/** 将当前页面键映射到顶部一级导航高亮项 */
function resolveTopTab(active: NavKey): TopTabKey | null {
  if (active === 'home' || active === 'bwg' || active === 'humanize') return 'home';
  if (active === 'keys') return 'keys';
  if (active === 'test-chat') return 'test';
  if (active === 'admin-users' || active === 'admin-models' || active === 'admin-billing') {
    return 'admin';
  }
  return null;
}

/** 持久化毛玻璃滑动胶囊顶栏（仅保留工作台、API Key、系统管理三个一级入口） */
export function TopNav({ active, user, search, onSearchChange, onNavigate }: TopNavProps) {
  const navRef = useRef<HTMLElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({ left: 0, width: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [code, setCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const activeTab = resolveTopTab(active);

  const items: {
    tab: TopTabKey;
    target: NavKey;
    label: string;
    href: string;
    icon: typeof LayoutGrid;
    show: boolean;
  }[] = [
    { tab: 'home', target: 'home', label: '工作台', href: '/', icon: LayoutGrid, show: true },
    { tab: 'keys', target: 'keys', label: 'API Key', href: '/app/keys', icon: KeyRound, show: true },
    {
      tab: 'test',
      target: 'test-chat',
      label: '测试功能',
      href: '/app/test/chat',
      icon: FlaskConical,
      show: user?.role === 'admin',
    },
    {
      tab: 'admin',
      target: 'admin-users',
      label: '系统管理',
      href: '/app/admin/users',
      icon: Settings,
      show: user?.role === 'admin',
    },
  ];

  const syncIndicator = () => {
    const nav = navRef.current;
    if (!nav || !activeTab) {
      setIndicator({ left: 0, width: 0 });
      return;
    }
    const target = nav.querySelector<HTMLElement>(`[data-nav="${activeTab}"]`);
    if (!target) {
      setIndicator({ left: 0, width: 0 });
      return;
    }
    setIndicator({ left: target.offsetLeft - 4, width: target.offsetWidth });
  };

  useLayoutEffect(syncIndicator, [activeTab, user?.role]);
  useEffect(() => {
    window.addEventListener('resize', syncIndicator);
    return () => window.removeEventListener('resize', syncIndicator);
  }, [activeTab, user?.role]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [menuOpen]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const sendCodeMutation = useMutation({
    mutationFn: (email: string) =>
      apiRequest('/api/auth/email-code', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),
    onSuccess: () => {
      setCountdown(60);
      showToast('验证码已发送至绑定邮箱');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const changePasswordMutation = useMutation({
    mutationFn: (payload: { code: string; newPassword: string }) =>
      apiRequest('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setPwdOpen(false);
      showToast('密码已更新');
    },
    onError: (err: Error) => showToast(err.message),
  });

  const handleNavClick = (key: NavKey, href: string) => {
    if (onNavigate) {
      onNavigate(key);
      return;
    }
    window.location.href = href;
  };

  /** 打开修改密码弹窗并重置表单 */
  const openPasswordDialog = () => {
    setMenuOpen(false);
    setCode('');
    setNewPassword('');
    setConfirmPassword('');
    setPwdOpen(true);
  };

  /** 提交修改密码表单 */
  const handlePasswordSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (changePasswordMutation.isPending) return;
    if (newPassword !== confirmPassword) {
      showToast('两次输入的新密码不一致');
      return;
    }
    changePasswordMutation.mutate({ code: code.trim(), newPassword });
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await apiRequest('/api/auth/logout', { method: 'POST' });
    queryClient.setQueryData(['auth', 'me'], null);
    showToast('已退出登录');
    if (window.location.pathname.startsWith('/app')) {
      window.location.href = '/login';
    }
  };

  return (
    <>
      <header className="sticky top-0 z-20 px-6 h-16 flex items-center justify-between gap-4 max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => handleNavClick('home', '/')}
            className="flex items-center gap-2 cursor-pointer group shrink-0"
          >
            <span className="relative w-7 h-7 rounded-lg bg-[#0e1913] text-white flex items-center justify-center text-sm font-bold tracking-tight transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
              M
              <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] absolute -right-0.5 -bottom-0.5 ring-2 ring-[#f4f5f4]" />
            </span>
          </button>

          <nav
            ref={navRef}
            className="mt-glass-pill rounded-full p-1 flex items-center gap-0.5 text-xs font-medium relative overflow-x-auto"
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
                const isActive = item.tab === activeTab;
                return (
                  <button
                    key={item.tab}
                    type="button"
                    data-nav={item.tab}
                    onClick={() => handleNavClick(item.target, item.href)}
                    className={`relative z-10 px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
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

        <div className="flex items-center gap-2 shrink-0">
          {onSearchChange && (
            <div className="relative hidden md:block">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#707e76]" />
              <input
                value={search ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索功能"
                className="mt-glass-pill h-8 w-36 focus:w-48 pl-8 pr-7 rounded-full text-xs text-[#0e1913] placeholder:text-[#707e76] focus:outline-none focus:border-[#0d6637]/40 transition-all duration-200"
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
              <button
                type="button"
                onClick={() => handleNavClick('points', '/app/points')}
                title="查看点数流水"
                className={`mt-glass-pill h-8 px-3 rounded-full text-xs font-mono font-medium flex items-center gap-1.5 cursor-pointer transition active:scale-95 ${
                  active === 'points'
                    ? 'border-[#0d6637]/40 text-[#0d6637]'
                    : user.points <= 0
                      ? 'text-[#b83333]'
                      : 'text-[#0e1913]'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{user.points} 点</span>
              </button>

              <div
                ref={accountRef}
                className="relative"
                onMouseEnter={() => setMenuOpen(true)}
                onMouseLeave={() => setMenuOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="mt-glass-pill h-8 px-2.5 sm:px-3 rounded-full text-xs font-medium text-[#0e1913] flex items-center gap-1.5 cursor-pointer transition active:scale-95"
                >
                  <span className="w-4 h-4 rounded-full bg-[#0d6637] text-white text-[10px] flex items-center justify-center font-semibold uppercase">
                    {user.username[0]}
                  </span>
                  <span className="hidden sm:inline">{user.username}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#707e76] transition-transform duration-150 ${
                      menuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <div
                  className={`absolute right-0 top-full pt-2 z-30 transition-all duration-150 ${
                    menuOpen
                      ? 'opacity-100 translate-y-0 pointer-events-auto'
                      : 'opacity-0 translate-y-1 pointer-events-none'
                  }`}
                >
                  <div className="mt-surface rounded-xl p-1.5 w-36 space-y-0.5 text-xs">
                    <button
                      type="button"
                      onClick={openPasswordDialog}
                      className="w-full px-2.5 py-2 rounded-lg text-[#0e1913] hover:bg-[#f4f5f4] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#505e56]" />
                      <span>修改密码</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full px-2.5 py-2 rounded-lg text-[#505e56] hover:bg-[#fef2f2] hover:text-[#b83333] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>退出登录</span>
                    </button>
                  </div>
                </div>
              </div>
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

      <Dialog open={pwdOpen} title="修改密码" onClose={() => setPwdOpen(false)}>
        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          <div className="space-y-2.5">
            {user && (
              <div className="flex items-center justify-between text-xs text-[#707e76]">
                <span>绑定邮箱</span>
                <span className="font-mono text-[#0e1913]">{user.email}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Input
                autoFocus
                placeholder="6 位邮箱验证码"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <Button
                type="button"
                variant="subtle"
                size="sm"
                className="shrink-0 h-10 px-3"
                disabled={countdown > 0 || sendCodeMutation.isPending || !user}
                onClick={() => user && sendCodeMutation.mutate(user.email)}
              >
                {countdown > 0 ? `${countdown}s` : '获取验证码'}
              </Button>
            </div>
            <Input
              type="password"
              placeholder="新密码"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Input
              type="password"
              placeholder="确认新密码"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="subtle" size="sm" onClick={() => setPwdOpen(false)}>
              取消
            </Button>
            <Button type="submit" size="sm" disabled={changePasswordMutation.isPending}>
              确认
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
