/* ============================================================
   Lumark — Looks
   Complete watermark styles, chosen by eye instead of by slider.
   ============================================================ */
import type { VisibleWatermarkConfig } from "./types";

/** Everything about the mark except its words. */
export type MarkStyle = Omit<VisibleWatermarkConfig, "visibleMarkText">;

export type LookId = "signature" | "quiet" | "center" | "pattern" | "stamp";

export interface Look {
  id: LookId;
  style: MarkStyle;
}

const SIGNATURE: MarkStyle = {
  ink: "auto",
  fontSize: 34,
  color: "#FFFFFF",
  opacity: 78,
  rotation: 0,
  position: "bottom-right",
  margin: 28,
  strokeWidth: 0,
  strokeColor: "#000000",
  strokeOpacity: 100,
  tile: { enabled: false, spacing: 110 },
};

/** Each look sets every field, so choosing one never leaves anything
 *  behind from the style before it. The first one is the default. */
export const LOOKS: Look[] = [
  { id: "signature", style: SIGNATURE },
  { id: "quiet", style: { ...SIGNATURE, fontSize: 22, opacity: 55 } },
  {
    id: "center",
    style: { ...SIGNATURE, fontSize: 84, opacity: 42, position: "center" },
  },
  {
    id: "pattern",
    style: {
      ...SIGNATURE,
      fontSize: 28,
      opacity: 45,
      rotation: -30,
      tile: { enabled: true, spacing: 110 },
    },
  },
  {
    id: "stamp",
    style: {
      ...SIGNATURE,
      ink: "fixed",
      fontSize: 60,
      color: "#D92D20",
      opacity: 80,
      rotation: -16,
      position: "center",
      strokeWidth: 2,
      strokeColor: "#FFFFFF",
      strokeOpacity: 70,
    },
  },
];

function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return a === b;
  const left = Object.entries(a);
  return (
    left.length === Object.keys(b).length &&
    left.every(([key, value]) => sameValue(value, (b as Record<string, unknown>)[key]))
  );
}

/** The look these settings match exactly, if any. */
export function matchingLook(config: VisibleWatermarkConfig): LookId | null {
  const { visibleMarkText: _, ...style } = config;
  return LOOKS.find((look) => sameValue(look.style, style))?.id ?? null;
}

/** Whether these settings can leave anything visible on a picture. */
export function leavesMark(config: VisibleWatermarkConfig): boolean {
  const outline = config.ink === "fixed" && config.strokeWidth > 0 && config.strokeOpacity > 0;
  return config.visibleMarkText.trim() !== "" && (config.opacity > 0 || outline);
}

/**
 * Tile spacing from before automatic ink existed. It used to be the
 * distance from one mark to the next; now it is the gap between them.
 * Taken over unchanged it would spread a saved pattern thinner. About
 * half keeps the marks at least as dense as they were.
 */
export function legacyTileGap(spacing: number): number {
  return Math.round(spacing * 0.55);
}
