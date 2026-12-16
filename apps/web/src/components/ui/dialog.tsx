import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface DialogProps {
  open: boolean;
  title: string;
  size?: 'md' | 'lg';
  onClose: () => void;
  children: ReactNode;
}

/** 轻量居中浮雕弹窗（仅允许点击关闭按钮关闭，禁止点击遮罩自动消失） */
export function Dialog({ open, title, size = 'md', onClose, children }: DialogProps) {
  if (!open) return null;

  return (
    <div className="mt-modal-backdrop fixed inset-0 z-50 bg-[#0e1913]/20 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div
        className={`mt-modal-panel mt-surface rounded-[20px] w-full ${
          size === 'lg' ? 'max-w-2xl' : 'max-w-md'
        } p-6 space-y-4`}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#0e1913]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭弹窗"
            className="text-[#707e76] hover:text-[#0e1913] p-1 rounded-full hover:bg-[#eff1ef] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
