import { legibleSample, paintMarks } from "./pixels";
import type { Pixels } from "./pixels";
import type { VisibleWatermarkConfig } from "./types";

/**
 * Paint a small sample, its mark enlarged up to `factor` times. Text
 * the engine refuses leaves the picture plain; the preview is where the
 * reason is explained.
 */
export function paintSample(
  canvas: HTMLCanvasElement,
  pixels: Pixels,
  config: VisibleWatermarkConfig,
  factor: number,
  toneMap?: Uint8Array
): void {
  const sample = legibleSample(config, pixels, factor);
  try {
    paintMarks(canvas, pixels, sample, null, toneMap);
  } catch {
    paintMarks(canvas, pixels, { ...sample, visibleMarkText: "" }, null, toneMap);
  }
}
