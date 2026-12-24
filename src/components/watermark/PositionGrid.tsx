import React from "react";
import { cn } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { rovingIndex } from "../../lib/roving";
import type { WatermarkAnchor, WatermarkPosition } from "../../lib/types";

interface PositionGridProps {
  // Receives the full union so Custom can be reflected as "no
  // active cell" — when the value is a Custom anchor, no grid
  // cell highlights and clicking any cell snaps back to that
  // grid anchor (re-anchoring out of Custom).
  value: WatermarkPosition;
  onChange: (pos: WatermarkAnchor) => void;
  className?: string;
}

const POSITIONS: WatermarkAnchor[] = [
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

export const PositionGrid: React.FC<PositionGridProps> = ({
  value,
  onChange,
  className,
}) => {
  const t = useT();
  const active = POSITIONS.findIndex((pos) => pos === value);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = rovingIndex(e.key, index, POSITIONS.length, 3);
    if (next === null) return;
    e.preventDefault();
    onChange(POSITIONS[next]);
    e.currentTarget.parentElement?.querySelectorAll("button")[next].focus();
  };

  return (
    <div className={cn("flex shrink-0 flex-col gap-2", className)}>
      <span className="t-label" aria-hidden>
        {t("inspector.position")}
      </span>
      <div className="pos-grid" role="radiogroup" aria-label={t("inspector.position")}>
        {POSITIONS.map((pos, i) => (
          <button
            key={pos}
            type="button"
            role="radio"
            aria-checked={i === active}
            // A dragged mark matches no cell; Tab then enters at the first.
            tabIndex={i === Math.max(active, 0) ? 0 : -1}
            onClick={() => onChange(pos)}
            onKeyDown={(e) => handleKeyDown(e, i)}
            aria-label={t(`position.${pos}`)}
            title={t(`position.${pos}`)}
            className={cn("pos-cell", i === active && "pos-cell-active")}
          >
            <span className="pos-cell-dot" />
          </button>
        ))}
      </div>
    </div>
  );
};
