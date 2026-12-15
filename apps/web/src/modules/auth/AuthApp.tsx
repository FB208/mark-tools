import { useEffect, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { showToast, ToastHost } from '@/components/toast';

type Mode = 'login' | 'register';
type LoginTab = 'password' | 'email';

/** 登录与注册页面交互组件 */
export function AuthApp() {
  const [mode, setMode] = useState<Mode>('login');
  const [loginTab, setLoginTab] = useState<LoginTab>('password');
  const [account, setAccount] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [sendingCode, setSendingCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleSendCode = async () => {
    if (!email.trim() || countdown > 0 || sendingCode) return;
    setError(null);
    setSendingCode(true);
    try {
      await apiRequest('/api/auth/email-code', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setCountdown(60);
      showToast('验证码已发送');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'register') {
        await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ username, email, password, code }),
        });
      } else if (loginTab === 'password') {
        await apiRequest('/api/auth/login/password', {
          method: 'POST',
          body: JSON.stringify({ account, password }),
        });
      } else {
        await apiRequest('/api/auth/login/email', {
          method: 'POST',
          body: JSON.stringify({ email, code }),
        });
      }
      window.location.href = '/';
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-6 h-16 flex items-center justify-between max-w-5xl w-full mx-auto">
        <a href="/" className="flex items-center gap-2.5 group">
          <span className="relative w-7 h-7 rounded-lg bg-[#0e1913] text-white flex items-center justify-center text-sm font-bold transition-transform group-hover:scale-105">
            M
            <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a] absolute -right-0.5 -bottom-0.5 ring-2 ring-[#f4f5f4]" />
          </span>
          <span className="text-sm font-semibold text-[#0e1913]">Mark Tools</span>
        </a>
        <a href="/" className="text-xs text-[#505e56] hover:text-[#0e1913] transition">
          返回工作台
        </a>
      </header>

      <div className="flex-1 flex items-center justify-center p-6">
        <form onSubmit={handleSubmit} className="stagger-item mt-surface rounded-[20px] w-full max-w-sm p-7 space-y-5">
          <h1 className="text-xl font-semibold tracking-tight text-[#0e1913]">
            {mode === 'login' ? '登录' : '注册'}
          </h1>

          {mode === 'login' && (
            <div className="relative grid grid-cols-2 bg-[#eff1ef] p-1 rounded-full text-xs font-medium">
              <div
                className="mt-seg-indicator"
                style={{ transform: `translateX(${loginTab === 'email' ? '100%' : '0%'})` }}
              />
              <button
                type="button"
                onClick={() => {
                  setLoginTab('password');
                  setError(null);
                }}
                className={`relative z-10 py-1.5 rounded-full transition-colors cursor-pointer ${
                  loginTab === 'password' ? 'text-[#0e1913]' : 'text-[#505e56]'
                }`}
              >
                账号密码
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginTab('email');
                  setError(null);
                }}
                className={`relative z-10 py-1.5 rounded-full transition-colors cursor-pointer ${
                  loginTab === 'email' ? 'text-[#0e1913]' : 'text-[#505e56]'
                }`}
              >
                邮箱验证码
              </button>
            </div>
          )}

          {mode === 'login' && loginTab === 'password' && (
            <div className="space-y-3">
              <Input
                type="text"
                placeholder="用户名或邮箱"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                required
              />
              <Input
                type="password"
                placeholder="密码"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          )}

          {mode === 'login' && loginTab === 'email' && (
            <div className="space-y-3">
              <Input
                type="email"
                placeholder="邮箱地址"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="6位验证码"
                  maxLength={6}
                  className="font-mono"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="subtle"
                  className="rounded-xl shrink-0 px-3.5 text-xs"
                  disabled={countdown > 0 || sendingCode || !email.trim()}
                  onClick={handleSendCode}
                >
                  {countdown > 0 ? `${countdown}s` : '获取验证码'}
                </Button>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <div className="space-y-3">
              <Input
                type="text"
                placeholder="用户名"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
              <Input
                type="email"
                placeholder="邮箱地址"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="6位验证码"
                  maxLength={6}
                  className="font-mono"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="subtle"
                  className="rounded-xl shrink-0 px-3.5 text-xs"
                  disabled={countdown > 0 || sendingCode || !email.trim()}
                  onClick={handleSendCode}
                >
                  {countdown > 0 ? `${countdown}s` : '获取验证码'}
                </Button>
              </div>
              <Input
                type="password"
                placeholder="设置密码（至少 6 位）"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          )}

          {error && <div className="text-xs text-[#b83333]">{error}</div>}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{mode === 'login' ? '登录' : '注册'}</span>
          </Button>

          <div className="flex items-center justify-between text-xs text-[#707e76] pt-1">
            <span>{mode === 'login' ? '还没有账号？' : '已有账号？'}</span>
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError(null);
              }}
              className="text-[#0d6637] font-medium hover:underline cursor-pointer"
            >
              {mode === 'login' ? '注册账号' : '返回登录'}
            </button>
          </div>
        </form>
      </div>

      <ToastHost />
    </div>
  );
}
