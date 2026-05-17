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
    <div className={cn("flex flex-col gap-1", className)}>
      <label className="text-xs font-medium text-[hsl(var(--color-text-secondary))]">
        Position
      </label>
      <div className="grid grid-cols-3 gap-1 w-fit">
        {POSITIONS.map((row) =>
          row.map((pos) => (
            <button
              key={pos}
              onClick={() => onChange(pos)}
              title={pos}
              className={cn(
                "w-7 h-7 rounded-[var(--radius-sm)]",
                "border transition-all duration-[var(--transition-fast)]",
                "cursor-pointer",
                value === pos
                  ? "bg-[hsl(var(--color-brand))] border-[hsl(var(--color-brand))] shadow-[var(--shadow-xs)]"
                  : "bg-[hsl(var(--color-surface))] border-[hsl(var(--color-border))] hover:border-[hsl(var(--color-border-hover))]"
              )}
            >
              <div
                className={cn(
                  "w-1.5 h-1.5 rounded-full mx-auto",
                  value === pos
                    ? "bg-white"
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
