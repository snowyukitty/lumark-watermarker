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
        "flex items-center justify-between gap-3 cursor-pointer",
        disabled && "opacity-50 cursor-not-allowed",
        className
      )}
    >
      <div className="flex flex-col gap-0.5">
        {label && (
          <span className="text-sm font-medium text-[hsl(var(--color-text))]">
            {label}
          </span>
        )}
        {description && (
          <span className="text-xs text-[hsl(var(--color-text-tertiary))]">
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
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full",
          "transition-colors duration-[var(--transition-normal)]",
          "focus-visible:outline-2 focus-visible:outline-offset-2",
          "focus-visible:outline-[hsl(var(--color-brand))]",
          checked
            ? "bg-[hsl(var(--color-brand))]"
            : "bg-[hsl(var(--color-bg-tertiary))]"
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm",
            "transition-transform duration-[var(--transition-normal)]",
            checked ? "translate-x-[18px]" : "translate-x-[3px]"
          )}
        />
      </button>
    </label>
  );
};
