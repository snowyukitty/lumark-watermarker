import React from "react";
import { cn } from "../../lib/utils";

interface SwitchProps {
  label?: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

export const Switch: React.FC<SwitchProps> = ({
  label,
  description,
  checked,
  disabled = false,
  onChange,
  className,
}) => {
  return (
    <label
      className={cn(
        "flex min-w-0 items-center justify-between gap-3 cursor-pointer rounded-[var(--radius-md)]",
        disabled && "opacity-60 cursor-not-allowed",
        className
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        {label && (
          <span className="break-words text-sm font-semibold leading-snug text-[hsl(var(--color-text))]">
            {label}
          </span>
        )}
        {description && (
          <span className="break-words text-xs leading-relaxed text-[hsl(var(--color-text-secondary))]">
            {description}
          </span>
        )}
      </div>
      <button
        role="switch"
        type="button"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border",
          "transition-all duration-[var(--transition-normal)] shadow-[var(--shadow-inset)]",
          "focus-visible:outline-2 focus-visible:outline-offset-2",
          "focus-visible:outline-[hsl(var(--color-brand))]",
          checked
            ? "border-[hsl(var(--color-brand)/0.34)] bg-gradient-to-b from-[hsl(var(--color-brand))] to-[hsl(var(--color-brand-active))]"
            : "border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-bg-tertiary)/0.6)]"
        )}
      >
        <span
          className={cn(
            "inline-block h-4 w-4 rounded-full bg-[hsl(var(--color-surface-elevated))] shadow-[var(--shadow-sm)]",
            "transition-transform duration-[var(--transition-normal)]",
            checked ? "translate-x-[23px]" : "translate-x-[3px]"
          )}
        />
      </button>
    </label>
  );
};
