import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useLumarkStore } from "../../lib/store";
import { renderLivePreview } from "../../lib/tauri";
import type { WatermarkPosition } from "../../lib/types";
import { formatFileSize } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { ImageOff, ImageIcon } from "lucide-react";

/**
 * Editor preview canvas — hybrid CSS overlay + Rust engine.
 *
 * ## Why hybrid
 *
 * v0.1 originally rendered the watermark via a pure CSS overlay.
 * Property-by-property mismatches with the Rust export engine
 * shipped (wrap, clamp, line-height, per-line alignment) — see
 * `docs/wysiwyg-contract.md` history.
 *
 * B.7 replaced the CSS overlay with a debounced invoke of the
 * Rust engine, eliminating CSS-vs-Rust drift entirely. That
 * worked for parity but introduced a different problem:
 * **typing / dragging produced no immediate visual feedback**
 * because the only render path was a 300 ms-debounced Rust
 * round-trip. Users described the editing experience as "almost
 * unusable" — sliders felt laggy and text input felt like typing
 * into a black hole.
 *
 * B.7.1 (this version) is the hybrid the good watermark tools
 * use (Lightroom, PhotoBulk, uMark): CSS overlay gives instant
 * visual feedback **during** interaction; the Rust render swaps
 * in **after** the user stops, becoming the ground-truth preview
 * for ≈300 ms onwards.
 *
 * ## What "WYSIWYG-guaranteed" means in the hybrid
 *
 * - **Settled preview** (after the user stops editing): rendered
 *   by `engine::visible::render`, the exact same call the
 *   export uses. This is what the user sees before clicking
 *   Export. **Export pixel-by-pixel matches the settled
 *   preview**, modulo the source-resolution difference (preview
 *   JPG ≤ 2000 px on longest edge; export at full resolution).
 * - **Interaction-time preview** (during typing / dragging):
 *   CSS overlay using property values mirrored from the engine
 *   (`white-space: pre`, `line-height: 1`, per-position
 *   `text-align`, no clamping). Close but NOT pixel-perfect
 *   because CSS and ab_glyph rasterize differently. This is a
 *   fast exploratory approximation, not a commitment.
 *
 * The transition between modes is silent and automatic:
 * - User edits config → CSS overlay shows immediately (instant)
 * - User stops for 300 ms → Rust render kicks off (~50–100 ms)
 * - Render completes → swap CSS overlay → Rust JPG (silent)
 * - User edits again → swap back to CSS overlay (instant)
 *
 * The user never has to know there are two modes.
 */

const REFERENCE_EDGE = 1000;
const RENDER_DEBOUNCE_MS = 300;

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
 * Map a 9-grid position to its CSS `text-align`.
 * Mirrors the per-line alignment that `draw_lines_onto` in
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
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderedPath, setRenderedPath] = useState<string | null>(null);
  // `pendingRender` means "the user is mid-edit; the Rust render
  // for the current config hasn't landed yet." While true, the
  // CSS overlay is the source of truth on screen. When false AND
  // `renderedPath` is set, we swap to the Rust render.
  const [pendingRender, setPendingRender] = useState(false);
  const renderTokenRef = useRef(0);

  // Track the displayed source image's actual on-screen pixels so
  // the CSS overlay can scale its font/margin to match what the
  // Rust engine will produce. Without this the overlay would
  // render at slider-px (absolute) instead of "px at a 1000-px-
  // short-edge reference image".
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [displaySize, setDisplaySize] = useState({ w: 0, h: 0 });

  const selectedImage = useMemo(
    () => images.find((img) => img.path === selectedPath),
    [images, selectedPath]
  );
  const sourcePreviewPath = selectedImage?.previewPath ?? null;

  // Reset all derived state when the user switches to a different
  // source image, so we never briefly show a previous image's
  // Rust render under the new image's CSS overlay.
  useEffect(() => {
    setLoadError(false);
    setRenderError(null);
    setRenderedPath(null);
    setPendingRender(false);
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

  // Debounced ground-truth render. Marks `pendingRender = true`
  // immediately on any config change so the CSS overlay takes
  // over while we wait for the Rust engine.
  useEffect(() => {
    if (!sourcePreviewPath) return;
    setPendingRender(true);
    const handle = window.setTimeout(async () => {
      const token = ++renderTokenRef.current;
      try {
        const path = await renderLivePreview({
          previewPath: sourcePreviewPath,
          config,
        });
        if (token === renderTokenRef.current) {
          setRenderedPath(path);
          setRenderError(null);
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (token === renderTokenRef.current) {
          setRenderError(message);
        }
      } finally {
        if (token === renderTokenRef.current) {
          setPendingRender(false);
        }
      }
    }, RENDER_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [sourcePreviewPath, config]);

  // Display mode decision.
  //
  // - "rust": settled mode. Show the engine-rendered JPG ONLY.
  //   No CSS overlay. This is the WYSIWYG-guaranteed preview.
  // - "overlay": interaction mode. Show the source preview JPG
  //   with a CSS overlay drawing the watermark text. Fast and
  //   responsive, close-but-not-pixel-perfect.
  //
  // We pick "rust" iff a render has landed AND no edit is
  // currently in flight AND no render error is active.
  const showSettledRustRender =
    renderedPath !== null && !pendingRender && renderError === null;

  // CSS overlay sizing. Scale slider-units to px the same way
  // the engine does, using the displayed image's short edge.
  const displayShortEdge = Math.min(displaySize.w, displaySize.h);
  const scaleFactor = displayShortEdge > 0 ? displayShortEdge / REFERENCE_EDGE : 0;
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
      // `pre` preserves user `\n` AND runs of spaces, never wraps
      // at width — matches engine behaviour (split on `\n` only).
      whiteSpace: "pre",
      textAlign: positionToTextAlign(config.position),
      fontWeight: 700,
      // `1` matches `engine::visible::measure_block`'s
      // `line_height = scale.y` (multiplier of 1.0). A previous
      // `1.2` here over-spaced multi-line preview vs export.
      lineHeight: 1,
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

  const sourceSrc = sourcePreviewPath ? convertFileSrc(sourcePreviewPath) : null;
  const renderedSrc =
    showSettledRustRender && renderedPath ? convertFileSrc(renderedPath) : null;
  const showError = !sourceSrc || loadError || renderError !== null;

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
                {renderError ?? t("preview.unavailableBody")}
              </p>
            </div>
          </div>
        ) : (
          <div className="relative inline-block max-h-full max-w-full overflow-hidden rounded-[var(--r-4)] bg-[hsl(var(--color-surface))] shadow-[var(--depth-3)]">
            <div className="relative checkerboard">
              {/* Source preview image. Always present for
                  ResizeObserver to measure displaySize. When in
                  settled mode, it's hidden behind the rendered
                  Rust image (which sits on top via the same
                  positioning). */}
              <img
                ref={imgRef}
                src={sourceSrc!}
                alt={selectedImage.name}
                className="block max-h-[calc(100vh-180px)] max-w-full object-contain"
                draggable={false}
                onError={() => setLoadError(true)}
              />
              {/* Settled mode: Rust-engine-rendered preview
                  layered on top of the source. Same dimensions,
                  same object-contain sizing — covers the source
                  exactly. */}
              {renderedSrc && (
                <img
                  src={renderedSrc}
                  alt=""
                  className="pointer-events-none absolute inset-0 block max-h-[calc(100vh-180px)] max-w-full object-contain"
                  draggable={false}
                />
              )}
              {/* Interaction mode: CSS overlay drawing the
                  watermark text. Only shown when we are NOT in
                  settled Rust-render mode, AND the user has
                  typed some text. */}
              {!showSettledRustRender &&
                config.visibleMarkText &&
                scaleFactor > 0 && (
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
