import React from "react";
import { cn } from "../../lib/utils";
import type { WatermarkPosition } from "../../lib/types";

interface PositionGridProps {
  value: WatermarkPosition;
  onChange: (pos: WatermarkPosition) => void;
  className?: string;
}

const POSITIONS: WatermarkPosition[][] = [
  ["top-left", "top-center", "top-right"],
  ["center-left", "center", "center-right"],
  ["bottom-left", "bottom-center", "bottom-right"],
];

export const PositionGrid: React.FC<PositionGridProps> = ({
  value,
  onChange,
  className,
}) => {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label className="text-xs font-semibold text-[hsl(var(--color-text-secondary))]">
        Position
      </label>
      <div className="grid w-full max-w-[150px] grid-cols-3 gap-1.5 rounded-[var(--radius-lg)] border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-muted)/0.7)] p-1.5 shadow-[var(--shadow-inset)]">
        {POSITIONS.map((row) =>
          row.map((pos) => (
            <button
              key={pos}
              onClick={() => onChange(pos)}
              title={pos}
              aria-label={`Set position ${pos}`}
              className={cn(
                "flex aspect-square min-h-10 items-center justify-center rounded-[var(--radius-md)]",
                "border transition-all duration-[var(--transition-fast)]",
                "cursor-pointer",
                value === pos
                  ? "border-[hsl(var(--color-brand)/0.32)] bg-gradient-to-b from-[hsl(var(--color-brand))] to-[hsl(var(--color-brand-active))] shadow-[var(--shadow-brand)]"
                  : "border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-elevated)/0.55)] hover:border-[hsl(var(--color-border-hover))] hover:bg-[hsl(var(--color-surface-elevated))]"
              )}
            >
              <div
                className={cn(
                  "h-3 w-3 rounded-[4px] transition-all",
                  value === pos
                    ? "bg-white/95 shadow-[0_0_0_3px_hsl(0_0%_100%/0.18)]"
                    : "bg-[hsl(var(--color-text-quaternary)/0.44)]"
                )}
              />
            </button>
          ))
        )}
      </div>
    </div>
  );
};
