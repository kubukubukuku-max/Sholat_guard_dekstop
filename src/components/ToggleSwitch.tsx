interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
}

export function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8C5A32] dark:focus-visible:outline-[#C8935B] ${
        checked
          ? 'border-[#8C5A32] bg-[#8C5A32] dark:border-[#C8935B] dark:bg-[#C8935B]'
          : 'border-[#D4C8B8] bg-[#E8DFD1] dark:border-[#41382E] dark:bg-[#2C261F]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-[#FDFBF7] shadow-xs transition-transform duration-150 dark:bg-[#171411] ${
          checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
        }`}
      />
    </button>
  );
}
