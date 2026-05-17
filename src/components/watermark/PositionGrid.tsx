import React from "react";
import { cn } from "../../lib/utils";
import { useT } from "../../lib/i18n";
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
  const t = useT();
  return (
    <div className={cn("flex shrink-0 flex-col gap-2", className)}>
      <span className="t-label">{t("inspector.position")}</span>
      <div className="pos-grid">
        {POSITIONS.map((row) =>
          row.map((pos) => (
            <button
              key={pos}
              type="button"
              onClick={() => onChange(pos)}
              aria-label={`Set position ${pos}`}
              title={pos}
              className={cn("pos-cell", value === pos && "pos-cell-active")}
            >
              <span className="pos-cell-dot" />
            </button>
          ))
        )}
      </div>
    </div>
  );
};
