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
        "flex min-w-0 cursor-pointer items-start justify-between gap-3",
        disabled && "cursor-not-allowed opacity-55",
        className
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        {label && (
          <span className="break-words text-[13px] font-medium leading-[1.4] text-[hsl(var(--color-text))]">
            {label}
          </span>
        )}
        {description && (
          <span className="break-words text-[12px] leading-[1.5] text-[hsl(var(--color-text-3))]">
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
          "relative mt-0.5 inline-flex h-[20px] w-[34px] shrink-0 items-center rounded-full",
          "transition-colors duration-[var(--t-med)]",
          "focus-visible:outline-none focus-visible:[box-shadow:var(--ring-focus)]",
          checked
            ? "bg-[hsl(var(--color-ink))]"
            : "bg-[hsl(var(--color-surface-3))] border border-[hsl(var(--color-hairline))]"
        )}
      >
        <span
          className={cn(
            "inline-block h-[14px] w-[14px] rounded-full shadow-[0_1px_3px_hsl(225_14%_18%/0.22)]",
            "transition-transform duration-[var(--t-med)]",
            checked
              ? "translate-x-[17px] bg-[hsl(var(--color-text-on-ink))]"
              : "translate-x-[3px] bg-[hsl(var(--color-surface))]"
          )}
        />
      </button>
    </label>
  );
};
