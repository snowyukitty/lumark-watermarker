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
      <div className="grid w-fit grid-cols-3 gap-1 rounded-[var(--radius-lg)] border border-[hsl(var(--color-border-subtle))] bg-[hsl(var(--color-surface-muted)/0.7)] p-1.5 shadow-[var(--shadow-inset)]">
        {POSITIONS.map((row) =>
          row.map((pos) => (
            <button
              key={pos}
              onClick={() => onChange(pos)}
              title={pos}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)]",
                "border transition-all duration-[var(--transition-fast)]",
                "cursor-pointer",
                value === pos
                  ? "border-[hsl(var(--color-brand)/0.28)] bg-[hsl(var(--color-surface-elevated))] shadow-[var(--shadow-sm)]"
                  : "border-transparent bg-transparent hover:border-[hsl(var(--color-border-subtle))] hover:bg-[hsl(var(--color-surface-hover)/0.76)]"
              )}
            >
              <div
                className={cn(
                  "h-2 w-2 rounded-full transition-all",
                  value === pos
                    ? "scale-125 bg-[hsl(var(--color-brand))] shadow-[0_0_0_4px_hsl(var(--color-brand)/0.14)]"
                    : "bg-[hsl(var(--color-text-tertiary))]"
                )}
              />
            </button>
          ))
        )}
      </div>
    </div>
  );
};
