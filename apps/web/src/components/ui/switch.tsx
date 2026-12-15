interface SwitchProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}

/** 平滑弹性开关 */
export function Switch({ checked, disabled, onChange, ariaLabel }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      data-on={checked ? 'true' : 'false'}
      onClick={() => onChange(!checked)}
      className="mt-switch cursor-pointer disabled:opacity-50"
    >
      <span className="mt-switch-knob" />
    </button>
  );
}
