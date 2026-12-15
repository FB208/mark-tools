import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'subtle' | 'outline' | 'danger';
  size?: 'sm' | 'md';
}

/** 雾白森绿风基础按钮 */
export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonProps) {
  const variantClasses = {
    primary: 'mt-btn-primary',
    subtle: 'mt-btn-subtle',
    outline: 'border border-[#0e1913]/10 text-[#505e56] hover:bg-[#eff1ef] transition active:scale-95',
    danger: 'border border-[#0e1913]/10 text-[#b83333] hover:bg-red-50 transition active:scale-95',
  };

  const sizeClasses = {
    sm: 'h-8 px-3 text-xs',
    md: 'h-10 px-4 text-sm',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-full font-medium cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}
