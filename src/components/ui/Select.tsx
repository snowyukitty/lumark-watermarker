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
      {label && <label className="t-label min-w-0 truncate">{label}</label>}
      <div className="field-surface relative h-9 min-w-0 rounded-[var(--r-3)]">
        <select
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={cn(
            "h-full w-full min-w-0 cursor-pointer appearance-none rounded-[var(--r-3)] bg-transparent px-3 pr-9 text-[13px]",
            "text-[hsl(var(--color-text))] focus:outline-none",
            "disabled:cursor-not-allowed disabled:opacity-55"
          )}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          size={13}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[hsl(var(--color-text-3))]"
        />
      </div>
    </div>
  );
};
