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
import { formatFileSize } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { ImageOff, ImageIcon } from "lucide-react";

/**
 * Editor preview canvas — single renderer (B.7.2).
 *
 * Every preview pixel comes from the Rust export engine via
 * `render_live_preview`. There is **no CSS overlay**. There is
 * **no second renderer** to drift from the first. There is no
 * visual swap, no jank, no "前端的樣式變來變去".
 *
 * For this to feel responsive instead of laggy, the Rust pipeline
 * is heavily optimized (B.7.2):
 *
 * 1. The decoded source RGBA is cached in memory on the Rust
 *    side, keyed by (path, mtime, target_short_edge). Subsequent
 *    renders skip the 30-50 ms JPG decode entirely.
 * 2. The engine renders at the **display short edge** (clamped
 *    to 400-1200 px), not the source image's full resolution.
 *    Watermark proportions are preserved because the engine
 *    scales everything by `min(w, h) / REFERENCE_EDGE`. Render
 *    time drops 4-6× vs the original B.7.
 * 3. Disk-cached output JPGs hit instantly on identical config.
 *
 * Combined, a typical re-render takes ~60-100 ms round-trip from
 * a keystroke. Debounce is therefore reduced from B.7.1's
 * 300 ms to just 50 ms — only enough to batch genuine bursts
 * (fast typing, slider drag) so we don't waste CPU on stale
 * intermediate states.
 *
 * The browser `<img>` element retains the previous rendered
 * frame until the new one fully loads — so even when the path
 * changes there's no flash to blank, just a quiet atomic swap.
 */

const RENDER_DEBOUNCE_MS = 50;

export const PreviewCanvas: React.FC = () => {
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const images = useLumarkStore((s) => s.images);
  const config = useLumarkStore((s) => s.visibleConfig);
  const t = useT();

  const [loadError, setLoadError] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [displayPath, setDisplayPath] = useState<string | null>(null);
  const renderTokenRef = useRef(0);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [displaySize, setDisplaySize] = useState({ w: 0, h: 0 });

  const selectedImage = useMemo(
    () => images.find((img) => img.path === selectedPath),
    [images, selectedPath]
  );
  const sourcePreviewPath = selectedImage?.previewPath ?? null;

  // Reset display state whenever the user switches to a
  // different source image. Initial state is the source preview
  // path so the user sees the loaded image immediately even
  // before the first Rust render completes.
  useEffect(() => {
    setLoadError(false);
    setRenderError(null);
    setDisplayPath(sourcePreviewPath);
  }, [sourcePreviewPath]);

  // Measure the displayed image's on-screen short edge so we can
  // tell the Rust engine the exact resolution to render at. The
  // engine scales the watermark proportionally regardless of
  // source size, so rendering at display resolution produces
  // visually-identical output to rendering at full source size
  // and then browser-downscaling — at 4-6× less CPU.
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

  // The single render path. Debounced 50 ms — just enough to
  // collapse fast keystroke bursts and slider drags so we don't
  // pile up redundant work; not enough to feel laggy. Stale
  // in-flight responses are dropped via the renderTokenRef
  // guard (only the latest invoke's result wins).
  useEffect(() => {
    if (!sourcePreviewPath) return;
    // Defer until ResizeObserver has measured at least once. On
    // initial mount displaySize.w is 0; firing a render before
    // we know the display size would force the engine to use
    // the minimum 400-px edge, which we'd then have to redo.
    if (displaySize.w === 0 || displaySize.h === 0) return;

    const handle = window.setTimeout(async () => {
      const token = ++renderTokenRef.current;
      const displayShortEdge = Math.round(
        Math.min(displaySize.w, displaySize.h)
      );
      try {
        const path = await renderLivePreview({
          previewPath: sourcePreviewPath,
          config,
          displayShortEdge,
        });
        if (token === renderTokenRef.current) {
          setDisplayPath(path);
          setRenderError(null);
        }
      } catch (e) {
        if (token === renderTokenRef.current) {
          setRenderError(e instanceof Error ? e.message : String(e));
        }
      }
    }, RENDER_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [sourcePreviewPath, config, displaySize.w, displaySize.h]);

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
                ref={imgRef}
                src={previewSrc!}
                alt={selectedImage.name}
                className="block max-h-[calc(100vh-180px)] max-w-full object-contain"
                draggable={false}
                onError={() => setLoadError(true)}
              />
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
