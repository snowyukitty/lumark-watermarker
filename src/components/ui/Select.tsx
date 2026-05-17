import React from "react";
import { cn } from "../../lib/utils";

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
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <label className="text-xs font-medium text-[hsl(var(--color-text-secondary))]">
          {label}
        </label>
      )}
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-8 w-full rounded-[var(--radius-md)] border px-2.5 text-sm",
          "bg-[hsl(var(--color-surface))] text-[hsl(var(--color-text))]",
          "border-[hsl(var(--color-border))]",
          "transition-colors duration-[var(--transition-fast)]",
          "hover:border-[hsl(var(--color-border-hover))]",
          "focus:outline-none focus:border-[hsl(var(--color-border-focus))]",
          "focus:ring-2 focus:ring-[hsl(var(--color-brand)/0.15)]",
          "cursor-pointer appearance-none",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          // Custom dropdown arrow
          "bg-[length:16px] bg-[right_8px_center] bg-no-repeat",
          `bg-[url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")]`,
          "pr-8"
        )}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};
