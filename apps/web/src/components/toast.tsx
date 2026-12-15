import { useEffect, useState } from 'react';

type ToastListener = (message: string) => void;
const listeners = new Set<ToastListener>();

/** 触发全局底部轻量毛玻璃 Toast 提示 */
export function showToast(message: string): void {
  listeners.forEach((fn) => fn(message));
}

/** 全局 Toast 挂载容器 */
export function ToastHost() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handler: ToastListener = (msg) => {
      setMessage(msg);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setMessage(null), 2200);
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!message) return null;

  return (
    <div className="pointer-events-none fixed bottom-6 left-1/2 z-50">
      <div className="mt-toast-enter mt-glass-pill px-4 py-2 rounded-full text-xs font-medium text-[#0e1913] flex items-center gap-2 whitespace-nowrap shadow-md">
        <span className="w-1.5 h-1.5 rounded-full bg-[#0d6637]" />
        <span>{message}</span>
      </div>
    </div>
  );
}
