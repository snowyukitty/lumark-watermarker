import React, { useCallback, useId } from "react";
import { cn } from "../../lib/utils";

interface SliderProps {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** When set, holding Shift while dragging snaps to this increment. */
  shiftSnap?: number;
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
  shiftSnap,
  unit = "",
  disabled = false,
  onChange,
  className,
}) => {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      let v = Number(e.target.value);
      if (shiftSnap && e.nativeEvent instanceof MouseEvent && e.nativeEvent.shiftKey) {
        v = Math.round(v / shiftSnap) * shiftSnap;
      }
      onChange(v);
    },
    [onChange, shiftSnap]
  );

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-2",
        disabled && "opacity-55",
        className
      )}
    >
      {label && (
        <div className="flex min-w-0 items-baseline justify-between gap-3">
          <label htmlFor={id} className="t-label min-w-0 truncate">{label}</label>
          <span className="t-num shrink-0 text-[12px] font-medium tabular-nums text-[hsl(var(--color-text-2))]">
            {value}
            <span className="ml-0.5 text-[hsl(var(--color-text-4))]">{unit}</span>
          </span>
        </div>
      )}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={handleChange}
        aria-valuetext={`${value}${unit}`}
        className={cn(
          "h-1 w-full min-w-0 cursor-pointer appearance-none rounded-full",
          "disabled:cursor-not-allowed",
          "focus-visible:outline-none focus-visible:[&::-webkit-slider-thumb]:[box-shadow:var(--ring-focus)]",
          "[&::-webkit-slider-thumb]:appearance-none",
          "[&::-webkit-slider-thumb]:w-[14px] [&::-webkit-slider-thumb]:h-[14px]",
          "[&::-webkit-slider-thumb]:rounded-full",
          "[&::-webkit-slider-thumb]:bg-[hsl(var(--color-surface))]",
          "[&::-webkit-slider-thumb]:shadow-[0_0_0_1.5px_hsl(var(--color-ink)),0_2px_4px_hsl(225_14%_18%/0.22)]",
          "[&::-webkit-slider-thumb]:transition-[transform,box-shadow] [&::-webkit-slider-thumb]:duration-[150ms]",
          "[&::-webkit-slider-thumb]:hover:scale-[1.15] [&::-webkit-slider-thumb]:hover:shadow-[0_0_0_1.5px_hsl(var(--color-ink)),0_0_0_4px_hsl(var(--color-ink)/0.12),0_2px_4px_hsl(225_14%_18%/0.22)]",
          "[&::-webkit-slider-thumb]:active:scale-[0.9]"
        )}
        style={{
          background: `linear-gradient(to right, hsl(var(--color-ink)) ${pct}%, hsl(var(--color-surface-3)) ${pct}%)`,
        }}
      />
    </div>
  );
};
