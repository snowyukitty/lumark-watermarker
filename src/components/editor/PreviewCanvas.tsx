import React, { useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useLumarkStore } from "../../lib/store";
import { renderLivePreview } from "../../lib/tauri";
import { formatFileSize } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { ImageOff, ImageIcon } from "lucide-react";

/**
 * Editor preview canvas.
 *
 * v0.1 originally drew the watermark via a CSS overlay on top of
 * the cached preview JPG. That meant the user was looking at the
 * browser's Skia rasterizer while the export ran through
 * `ab_glyph` + `imageproc` — two completely different rendering
 * pipelines, with different antialiasing, different subpixel
 * positioning, different glyph hinting. Multiple parity bugs
 * shipped because of this (wrap, position-clamp, line-height,
 * per-line alignment). Even with perfect property parity, subtle
 * differences would always remain.
 *
 * Since B.7 the preview is rendered through the **same Rust
 * engine that does the export**. The webview no longer rasterizes
 * any watermark text; it just displays the JPG that the engine
 * produced. There is no CSS-vs-Rust contract to maintain because
 * there is only one render path. See
 * `src-tauri/src/commands/live_preview.rs`.
 *
 * Performance: debounced 300 ms after the last config change to
 * avoid one render per slider pixel. A typical re-render of a
 * 1254 × 1254 preview takes ~50–100 ms in the Rust engine, so the
 * user sees their edits reflected in ~400 ms after settling on a
 * value. During that window the previously-rendered preview stays
 * visible — no flash, no skeleton, just a quiet swap when the new
 * one is ready.
 */

const RENDER_DEBOUNCE_MS = 300;

export const PreviewCanvas: React.FC = () => {
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const images = useLumarkStore((s) => s.images);
  const config = useLumarkStore((s) => s.visibleConfig);
  const t = useT();

  const [loadError, setLoadError] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  // `displayPath` is what the <img> actually shows. We hold on to
  // the previously-rendered path while a new render is in flight
  // so the canvas does NOT flash. Initial value is the source
  // preview path so the user sees the loaded image immediately
  // even before the first render returns.
  const [displayPath, setDisplayPath] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const renderTokenRef = useRef(0);

  const selectedImage = useMemo(
    () => images.find((img) => img.path === selectedPath),
    [images, selectedPath]
  );
  const sourcePreviewPath = selectedImage?.previewPath ?? null;

  // Reset error / display state whenever the user switches to a
  // different source image.
  useEffect(() => {
    setLoadError(false);
    setRenderError(null);
    setDisplayPath(sourcePreviewPath);
  }, [sourcePreviewPath]);

  // Debounced live re-render through the Rust engine. Same code
  // path as `apply_visible_watermark` / `process_batch` — what you
  // see here is exactly what the export will produce, modulo the
  // resolution difference (preview JPG ≤ 2000 px on longest edge,
  // export at the original full resolution).
  useEffect(() => {
    if (!sourcePreviewPath) return;

    const handle = window.setTimeout(async () => {
      const token = ++renderTokenRef.current;
      setIsRendering(true);
      setRenderError(null);
      try {
        const path = await renderLivePreview({
          previewPath: sourcePreviewPath,
          config,
        });
        // Only honour the latest in-flight invocation. If a newer
        // edit kicked off another render while we were waiting,
        // its result wins — don't overwrite it with this stale one.
        if (token === renderTokenRef.current) {
          setDisplayPath(path);
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (token === renderTokenRef.current) {
          setRenderError(message);
        }
      } finally {
        if (token === renderTokenRef.current) {
          setIsRendering(false);
        }
      }
    }, RENDER_DEBOUNCE_MS);

    return () => window.clearTimeout(handle);
  }, [sourcePreviewPath, config]);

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

  const previewSrc = displayPath ? convertFileSrc(displayPath) : null;
  // Asset-protocol load failure on the displayed image (rare —
  // could happen if a cached file is deleted from under us) OR a
  // hard render error from the Rust engine (e.g. CJK text + CJK
  // font missing) both surface as the polished fallback card.
  const showError = !previewSrc || loadError || renderError !== null;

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
              <img
                src={previewSrc!}
                alt={selectedImage.name}
                className="block max-h-[calc(100vh-180px)] max-w-full object-contain"
                draggable={false}
                onError={() => setLoadError(true)}
              />
              {isRendering && (
                <div
                  className="pointer-events-none absolute right-2 top-2 h-1.5 w-1.5 animate-pulse rounded-full bg-[hsl(var(--color-text-3))]"
                  aria-label="Updating preview"
                />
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
