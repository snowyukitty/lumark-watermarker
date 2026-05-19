import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useLumarkStore } from "../../lib/store";
import type { WatermarkPosition } from "../../lib/types";

/**
 * Map a 9-grid position to its CSS `text-align`.
 *
 * MUST match the per-line horizontal alignment that
 * `draw_lines_onto` in `src-tauri/src/engine/visible.rs` performs:
 * left-anchored positions left-align each line within the block,
 * right-anchored positions right-align, centered positions center.
 *
 * Using a constant `text-align: center` (a previous version did
 * this) broke parity for multi-line text with varying line widths
 * at *Left / *Right anchors — the export would right-align short
 * lines to the right edge while the preview centered them. Anchor
 * = visual alignment is the principle.
 */
function positionToTextAlign(
  position: WatermarkPosition
): React.CSSProperties["textAlign"] {
  switch (position) {
    case "top-left":
    case "center-left":
    case "bottom-left":
      return "left";
    case "top-right":
    case "center-right":
    case "bottom-right":
      return "right";
    default:
      return "center";
  }
}
import { formatFileSize } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { ImageOff, ImageIcon } from "lucide-react";

/**
 * Reference short-edge length used to scale font_size / margin slider
 * values consistently across the CSS preview and the Rust export
 * engine. MUST match `REFERENCE_EDGE` in
 * `src-tauri/src/engine/visible.rs` — keep both in sync.
 */
const REFERENCE_EDGE = 1000;

function positionToStyle(
  position: WatermarkPosition,
  margin: number
): React.CSSProperties {
  const base: React.CSSProperties = { position: "absolute", margin };
  switch (position) {
    case "top-left":      return { ...base, top: 0, left: 0 };
    case "top-center":    return { ...base, top: 0, left: "50%", transform: "translateX(-50%)" };
    case "top-right":     return { ...base, top: 0, right: 0 };
    case "center-left":   return { ...base, top: "50%", left: 0, transform: "translateY(-50%)" };
    case "center":        return { ...base, top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
    case "center-right":  return { ...base, top: "50%", right: 0, transform: "translateY(-50%)" };
    case "bottom-left":   return { ...base, bottom: 0, left: 0 };
    case "bottom-center": return { ...base, bottom: 0, left: "50%", transform: "translateX(-50%)" };
    case "bottom-right":  return { ...base, bottom: 0, right: 0 };
  }
}

export const PreviewCanvas: React.FC = () => {
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const images = useLumarkStore((s) => s.images);
  const config = useLumarkStore((s) => s.visibleConfig);
  const t = useT();
  const [loadError, setLoadError] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [displaySize, setDisplaySize] = useState({ w: 0, h: 0 });

  const selectedImage = useMemo(
    () => images.find((img) => img.path === selectedPath),
    [images, selectedPath]
  );

  useEffect(() => {
    setLoadError(false);
  }, [selectedImage?.previewPath, selectedImage?.path]);

  // Track the displayed image's actual on-screen size so the overlay can
  // scale by it. This is the missing piece that made the preview and the
  // export drift apart — the engine scales by the image's short edge in
  // image pixels, so the preview must scale by the *displayed* short
  // edge in CSS pixels.
  useLayoutEffect(() => {
    const el = imgRef.current;
    if (!el) return;
    const measure = () =>
      setDisplaySize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [selectedImage?.previewPath]);

  // Effective px = slider × (display short edge / REFERENCE_EDGE).
  const displayShortEdge = Math.min(displaySize.w, displaySize.h);
  const scaleFactor = displayShortEdge > 0
    ? displayShortEdge / REFERENCE_EDGE
    : 0;
  const effectiveFontPx = Math.max(1, config.fontSize * scaleFactor);
  const effectiveMarginPx = Math.max(0, config.margin * scaleFactor);

  const watermarkStyle = useMemo((): React.CSSProperties => {
    const pos = positionToStyle(config.position, effectiveMarginPx);
    return {
      ...pos,
      fontSize: `${effectiveFontPx}px`,
      color: config.color,
      opacity: config.opacity / 100,
      transform: `${pos.transform ?? ""} rotate(${config.rotation}deg)`.trim(),
      // `pre` preserves both user newlines AND runs of spaces, and
      // does NOT word-wrap at the container edge. This matches
      // `engine/visible.rs` exactly — the Rust engine splits text
      // ONLY on `\n`, never at word boundaries. If we used
      // `pre-line` (or any wrapping mode) here the preview would
      // silently wrap long text into multiple visual lines while
      // the export still renders one long overflowing line — a
      // catastrophic WYSIWYG break. If the user's text is too
      // wide, they should SEE it overflow in the preview and
      // either shorten it, reduce font size, or press Enter to
      // wrap explicitly. No silent reflow.
      whiteSpace: "pre",
      // textAlign mirrors the chosen anchor (Rust's
      // `draw_lines_onto` per-line alignment). See
      // `positionToTextAlign` above.
      textAlign: positionToTextAlign(config.position),
      fontWeight: 700,
      // lineHeight: 1 means each line box is exactly font-size
      // tall, identical to Rust's `line_height = scale.y` in
      // `engine/visible.rs::measure_block`. A previous version
      // used `1.2`, which spaced multi-line text 20 % further
      // apart in the preview than in the export. A tighter or
      // looser line-height is a separate design choice — change
      // BOTH sides together if so.
      lineHeight: 1,
      pointerEvents: "none",
      userSelect: "none",
      // No text-shadow: the Rust export does not add one, and a
      // semi-transparent black shadow at low foreground opacity drags
      // the visible colour toward black. Keep both sides plain so they
      // match pixel-for-pixel.
    };
  }, [
    config.color,
    config.opacity,
    config.position,
    config.rotation,
    effectiveFontPx,
    effectiveMarginPx,
  ]);

  if (!selectedImage) {
    return (
      <div className="region-canvas flex flex-1 items-center justify-center">
        <div className="flex flex-col items-center gap-2 text-[hsl(var(--color-text-3))]">
          <ImageIcon size={26} strokeWidth={1.2} />
          <span className="text-[12px]">{t("preview.selectImage")}</span>
        </div>
      </div>
    );
  }

  const previewSrc = selectedImage.previewPath
    ? convertFileSrc(selectedImage.previewPath)
    : null;
  const showError = !previewSrc || loadError;

  return (
    <div className="region-canvas relative flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 items-center justify-center px-8 pt-8 pb-4">
        {showError ? (
          <div className="flex max-w-[420px] flex-col items-center gap-3 rounded-[var(--r-5)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] px-6 py-7 text-center shadow-[var(--depth-2)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--r-4)] bg-[hsl(var(--color-surface-2))] text-[hsl(var(--color-text-3))]">
              <ImageOff size={18} strokeWidth={1.6} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="t-h3">{t("preview.unavailableTitle")}</p>
              <p className="t-meta text-[12px] leading-[1.55]">
                {t("preview.unavailableBody")}
              </p>
            </div>
          </div>
        ) : (
          <div className="relative inline-block max-h-full max-w-full overflow-hidden rounded-[var(--r-4)] bg-[hsl(var(--color-surface))] shadow-[var(--depth-3)]">
            <div className="relative checkerboard">
              <img
                ref={imgRef}
                src={previewSrc}
                alt={selectedImage.name}
                className="block max-h-[calc(100vh-180px)] max-w-full object-contain"
                draggable={false}
                onError={() => setLoadError(true)}
              />
              {config.visibleMarkText && scaleFactor > 0 && (
                <div style={watermarkStyle}>{config.visibleMarkText}</div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 px-6 pb-4 pt-1">
        <p className="t-meta min-w-0 truncate text-[11.5px] font-medium text-[hsl(var(--color-text-2))]">
          {selectedImage.name}
        </p>
        <p className="t-num shrink-0 text-[11px] text-[hsl(var(--color-text-3))]">
          {selectedImage.width} × {selectedImage.height} ·{" "}
          {formatFileSize(selectedImage.size)}
        </p>
      </div>
    </div>
  );
};
