import React from "react";
import { cn } from "../../lib/utils";
import { ChevronDown } from "lucide-react";

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export const Select: React.FC<SelectProps> = ({
  label,
  value,
  options,
  onChange,
  disabled = false,
  className,
}) => {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && (
        <label className="min-w-0 truncate text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
          {label}
        </label>
      )}
      <div className="relative min-w-0">
        <select
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "h-9 w-full min-w-0 rounded-[var(--radius-md)] px-3 pr-9 text-sm",
            "field-base text-[hsl(var(--color-text))]",
            "transition-all duration-[var(--transition-fast)]",
            "hover:border-[hsl(var(--color-border-hover))]",
            "focus:outline-none focus:border-[hsl(var(--color-border-focus))] focus:bg-[hsl(var(--color-surface-elevated))]",
            "focus:ring-4 focus:ring-[hsl(var(--color-brand)/0.12)]",
            "cursor-pointer appearance-none",
            "disabled:opacity-60 disabled:cursor-not-allowed"
          )}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={15}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--color-text-tertiary))]"
        />
      </div>
    </div>
  );
};
