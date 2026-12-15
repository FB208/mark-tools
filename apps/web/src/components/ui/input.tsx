import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/** 雾白森绿风基础输入框 */
export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn('mt-input w-full h-10 px-3.5 rounded-xl text-sm placeholder:text-[#707e76]', className)}
      {...props}
    />
  );
}
