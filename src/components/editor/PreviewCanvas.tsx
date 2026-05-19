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
import { formatFileSize } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { ImageOff, ImageIcon } from "lucide-react";

/**
 * Editor preview canvas — CSS overlay stabilization (B.7.3).
 *
 * ## What changed
 *
 * B.7 (pure Rust render via IPC) and B.7.2 (optimized pure Rust)
 * both broke a fundamental UX requirement: during the IPC
 * round-trip, the watermark was either stale (showing last
 * render) or invisible (no overlay drawn). The user reported
 * "水印已经无法正常显示" — the watermark wasn't displaying
 * properly during edits.
 *
 * B.7.1 (CSS overlay + Rust render hybrid) avoided that but had
 * its own problem: the swap from CSS rasterizer to ab_glyph
 * rasterizer was perceptibly different ("變來變去").
 *
 * **All three architectures shared one root cause: two
 * renderers, neither fast enough to be the sole renderer in a
 * webview context.**
 *
 * The architecturally correct fix is to compile the Rust engine
 * to WASM and run it in the webview directly — same code on
 * both sides, zero IPC, 60fps editing. That refactor (B.8) is
 * coming next.
 *
 * This file (B.7.3) is the immediate stabilization step: drop
 * the Rust live-preview invocation entirely from the editor.
 * The editor's preview is now pure CSS overlay, always
 * responsive, always visible. The WYSIWYG promise is
 * temporarily relaxed to "very close to export but subpixel-
 * level rasterizer differences exist" — every property fix
 * from B.6.1 / B.6.2 is preserved so the difference between
 * preview and export is small enough that the user can iterate
 * confidently and verify the final result on export.
 *
 * The Rust `render_live_preview` command is intentionally kept
 * registered in `lib.rs` — it will be used by B.8's WASM
 * fallback path for any rendering that can't happen in the
 * webview (e.g., very large images).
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

/**
 * Map a 9-grid position to its CSS `text-align`. Mirrors the
 * per-line alignment that `draw_lines_onto` in
 * `src-tauri/src/engine/visible.rs` performs.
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
  const sourcePreviewPath = selectedImage?.previewPath ?? null;

  useEffect(() => {
    setLoadError(false);
  }, [sourcePreviewPath]);

  useLayoutEffect(() => {
    const el = imgRef.current;
    if (!el) return;
    const measure = () =>
      setDisplaySize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sourcePreviewPath]);

  // CSS overlay sizing. Scale slider-units to px the same way
  // the Rust engine does, using the displayed image's short
  // edge. Same formula as `engine::visible::scale_to_image`:
  //   effective_px = slider × (short_edge / REFERENCE_EDGE)
  const displayShortEdge = Math.min(displaySize.w, displaySize.h);
  const scaleFactor = displayShortEdge > 0 ? displayShortEdge / REFERENCE_EDGE : 0;
  const effectiveFontPx = Math.max(1, config.fontSize * scaleFactor);
  const effectiveMarginPx = Math.max(0, config.margin * scaleFactor);

  // Every property here mirrors the engine. See
  // `engine/visible.rs` contract comments rules 1-7 and
  // `docs/wysiwyg-contract.md` for what each does and why.
  const watermarkStyle = useMemo((): React.CSSProperties => {
    const pos = positionToStyle(config.position, effectiveMarginPx);
    return {
      ...pos,
      fontSize: `${effectiveFontPx}px`,
      color: config.color,
      opacity: config.opacity / 100,
      transform: `${pos.transform ?? ""} rotate(${config.rotation}deg)`.trim(),
      whiteSpace: "pre",                            // matches engine: split on \n only
      textAlign: positionToTextAlign(config.position),
      fontWeight: 700,
      lineHeight: 1,                                // matches engine: line_height = scale.y
      pointerEvents: "none",
      userSelect: "none",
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

  const previewSrc = sourcePreviewPath ? convertFileSrc(sourcePreviewPath) : null;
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
                src={previewSrc!}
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
