import type { ImageItem, VisibleWatermarkConfig } from "./types";

export type ExportEligibility =
  | { ok: true }
  | { ok: false; reasonKey: string };

/** Check only the images included in this export, using their effective text. */
export function checkEligibility(
  images: readonly Pick<ImageItem, "path">[],
  visibleConfig: Pick<VisibleWatermarkConfig, "visibleMarkText">,
  imageOverrides: Record<string, Partial<VisibleWatermarkConfig>>,
  imageWatermarkActive: boolean,
  hiddenMarkActive: boolean,
  outputDir: string
): ExportEligibility {
  if (images.length === 0) return { ok: false, reasonKey: "export.needImages" };
  const hasText = images.some((image) =>
    (imageOverrides[image.path]?.visibleMarkText ?? visibleConfig.visibleMarkText).trim()
  );
  if (!hasText && !imageWatermarkActive && !hiddenMarkActive)
    return { ok: false, reasonKey: "export.needWatermark" };
  if (!outputDir.trim()) return { ok: false, reasonKey: "export.needFolder" };
  return { ok: true };
}
