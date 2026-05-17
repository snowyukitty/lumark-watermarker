import React, { useCallback } from "react";
import { cn } from "../../lib/utils";

interface SliderProps {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  className?: string;
}

export const Slider: React.FC<SliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  disabled = false,
  onChange,
  className,
}) => {
  const percentage = ((value - min) / (max - min)) * 100;

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(Number(e.target.value));
    },
    [onChange]
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && (
        <div className="flex min-w-0 items-center justify-between gap-3">
          <label className="min-w-0 truncate text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
            {label}
          </label>
          <span className="shrink-0 rounded-full bg-[hsl(var(--color-surface-muted))] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[hsl(var(--color-text-secondary))]">
            {value}
            {unit}
          </span>
        </div>
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={handleChange}
        className={cn(
          "h-2 w-full min-w-0 rounded-full appearance-none cursor-pointer",
          "bg-[hsl(var(--color-bg-tertiary)/0.62)]",
          "transition-opacity duration-[var(--transition-fast)]",
          "disabled:opacity-55 disabled:cursor-not-allowed",
          "[&::-webkit-slider-thumb]:appearance-none",
          "[&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4",
          "[&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border",
          "[&::-webkit-slider-thumb]:border-[hsl(var(--color-brand)/0.4)]",
          "[&::-webkit-slider-thumb]:bg-[hsl(var(--color-surface-elevated))]",
          "[&::-webkit-slider-thumb]:shadow-[var(--shadow-md)]",
          "[&::-webkit-slider-thumb]:transition-transform",
          "[&::-webkit-slider-thumb]:hover:scale-110",
        )}
        style={{
          background: disabled
            ? undefined
            : `linear-gradient(to right, hsl(var(--color-brand)) ${percentage}%, hsl(var(--color-bg-tertiary)) ${percentage}%)`,
        }}
      />
    </div>
  );
};
