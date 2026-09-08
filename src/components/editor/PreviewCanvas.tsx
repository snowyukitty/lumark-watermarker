import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useLumarkStore } from "../../lib/store";
import { usePreviewAssets } from "../../lib/previewAssets";
import {
  ensureEngineReady,
  renderWatermarkInWasm,
  computeWatermarkBbox,
} from "../../lib/wasmEngine";
import type { WatermarkBbox } from "../../lib/wasmEngine";
import { formatFileSize } from "../../lib/utils";
import { useT } from "../../lib/i18n";
import { ImageOff, ImageIcon } from "lucide-react";

/**
 * Editor preview canvas — B.8 single WASM renderer.
 *
 * The watermark is rendered by the exact same Rust engine that
 * produces the final export, compiled to WASM and running
 * inside the webview. Zero IPC. No CSS overlay. No Rust round-
 * trip. One render path. Pixel-perfect WYSIWYG.
 *
 * ## Pipeline
 *
 * 1. Source preview JPG loads via the asset protocol into an
 *    `Image` element.
 * 2. On load, we draw it to a hidden offscreen canvas, clamped
 *    to `MAX_RENDER_SHORT_EDGE` (1000 px) on the short edge.
 *    The watermark engine scales everything by
 *    `min(w, h) / REFERENCE_EDGE = 1000`, so rendering at a
 *    clamped size produces visually-identical results to
 *    rendering at full source size — at a fraction of the CPU
 *    cost. The "render buffer" RGBA bytes are cached.
 * 3. On any `visibleConfig` change, we hand the cached RGBA to
 *    WASM, get back the watermarked RGBA, and `putImageData`
 *    to the visible canvas. The whole round-trip is purely
 *    in-process: no `fetch`, no IPC, no disk. Typical timing
 *    on a 1000 × 700 buffer: 15-40 ms.
 * 4. Window resize re-runs the clamped downscale.
 *
 * The visible `<canvas>` element has its pixel buffer at the
 * render-buffer resolution and CSS-scales to fit the display
 * area. The browser handles smooth visual scaling.
 *
 * ## Why this, not the previous architectures
 *
 * Every previous architecture (CSS overlay, pure Rust IPC,
 * hybrid, optimized Rust IPC) had at least one of: WYSIWYG
 * drift, visible swap jank, or perceived input lag. The call to
 * reset the underlying rendering framework was the right one —
 * none of those could deliver "always-visible watermark with
 * instant feedback AND pixel-true WYSIWYG" simultaneously.
 *
 * Running the engine in WASM in the webview is the
 * architecture every serious in-browser image tool uses
 * (Squoosh, Photopea). It eliminates the CSS/native split
 * entirely: there is one renderer; both preview and export
 * call the same `engine::visible::render` function with the
 * same `VisibleConfig`; the only difference is render
 * resolution (preview: clamped to ≤ 1000 px short edge for
 * speed; export: full source resolution).
 */

const MAX_RENDER_SHORT_EDGE = 1000;

/**
 * Minimum CSS-pixel pointer movement before a pointerdown commits
 * to a drag-to-position. Below the threshold the click is treated
 * as an inspection click (no-op), so casual taps don't snap the
 * watermark to a random spot. 8 px matches the desktop convention
 * for "drag vs click" and is large enough to absorb tablet jitter
 * without feeling sticky.
 */
const DRAG_THRESHOLD_PX = 8;

interface RenderBuffer {
  data: Uint8Array; // RGBA, owned (not aliased with offscreen canvas)
  width: number;
  height: number;
}

/**
 * Load a source preview JPG and downscale it to the render
 * buffer size. Runs once per (path, max-short-edge) tuple.
 *
 * Uses `fetch` + `createImageBitmap` rather than `<img>` +
 * `drawImage` because:
 *
 * 1. Drawing an `<img>` whose source came from a different
 *    origin (asset.localhost vs the webview's dev origin)
 *    taints the destination canvas. `ctx.getImageData()`
 *    on a tainted canvas throws `SecurityError`, which is
 *    exactly the symptom that caused B.8 to report
 *    "Preview unavailable" on every loaded image.
 * 2. `createImageBitmap(blob)` builds a bitmap from raw
 *    bytes that has no origin info, so the canvas stays
 *    clean and `getImageData` works.
 * 3. This is also how Squoosh and Photopea load images for
 *    their canvas-based pipelines — proven pattern.
 *
 * `fetch` against Tauri's asset protocol requires the file to
 * be in `assetProtocol.scope`. Cached previews live in
 * `$APPCACHE/<bundle-id>/previews/` which is in scope via
 * `$APPCACHE/**`.
 */
async function loadSourceAsRenderBuffer(
  srcUrl: string,
  maxShortEdge: number
): Promise<RenderBuffer> {
  const response = await fetch(srcUrl);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch preview from asset protocol: HTTP ${response.status} ${response.statusText}`
    );
  }
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);

  try {
    const sw = bitmap.width;
    const sh = bitmap.height;
    if (sw === 0 || sh === 0) {
      throw new Error(`Preview image has zero dimensions (${sw}×${sh})`);
    }
    const shortEdge = Math.min(sw, sh);
    const scale =
      shortEdge > maxShortEdge ? maxShortEdge / shortEdge : 1;
    const targetW = Math.max(1, Math.round(sw * scale));
    const targetH = Math.max(1, Math.round(sh * scale));

    const tmp = document.createElement("canvas");
    tmp.width = targetW;
    tmp.height = targetH;
    const ctx = tmp.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      throw new Error("Could not get 2D context for offscreen canvas");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    const imageData = ctx.getImageData(0, 0, targetW, targetH);
    // Copy out — the source `imageData.data` is tied to the
    // offscreen canvas's lifetime, which goes away as soon as
    // `tmp` is GC'd. WASM call will read from this buffer.
    const data = new Uint8Array(imageData.data.buffer.slice(0));
    return { data, width: targetW, height: targetH };
  } finally {
    bitmap.close();
  }
}

export const PreviewCanvas: React.FC = () => {
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const images = useLumarkStore((s) => s.images);
  const globalConfig = useLumarkStore((s) => s.visibleConfig);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const imageWmConfig = useLumarkStore((s) => s.imageWatermarkConfig);
  const logoPath = useLumarkStore((s) => s.logoPath);
  const asset = usePreviewAssets();
  const logoPending = imageWmConfig.enabled && (asset.path !== logoPath || asset.status === "loading");
  const logoError = imageWmConfig.enabled && !logoPending && asset.status !== "ready";
  const setGlobalConfig = useLumarkStore((s) => s.setVisibleConfig);
  const setImageOverride = useLumarkStore((s) => s.setImageOverride);

  const hasOverride = selectedPath ? selectedPath in imageOverrides : false;
  const override = selectedPath ? imageOverrides[selectedPath] : undefined;
  const config = useMemo(
    () => (hasOverride ? { ...globalConfig, ...override } : globalConfig),
    [globalConfig, override, hasOverride]
  );
  const setConfig = useCallback(
    (patch: Partial<typeof globalConfig>) => {
      if (hasOverride && selectedPath) {
        setImageOverride(selectedPath, patch);
      } else {
        setGlobalConfig(patch);
      }
    },
    [hasOverride, selectedPath, setGlobalConfig, setImageOverride]
  );
  const t = useT();

  const canvasPipetteTarget = useLumarkStore((s) => s.canvasPipetteTarget);
  const setCanvasPipetteTarget = useLumarkStore((s) => s.setCanvasPipetteTarget);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderBuffer, setRenderBuffer] = useState<RenderBuffer | null>(null);
  const [wasmReady, setWasmReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const [hovering, setHovering] = useState(false);
  const bboxRef = useRef<WatermarkBbox | null>(null);
  // Imperative handle so pointerup can clear snap guides in the
  // same frame it fires. The ref is populated by the effect that
  // owns drawOverlay below.
  const drawOverlayRef = useRef<(() => void) | null>(null);

  // U2: Undo ring buffer for Custom anchor positions.
  const UNDO_MAX = 8;
  const undoStackRef = useRef<{ x: number; y: number }[]>([]);

  // U14: Keyboard nudge constants (fractional image coordinates).
  const NUDGE_SMALL = 0.005;
  const NUDGE_LARGE = 0.03;

  /**
   * Pointer state machine for drag-to-position:
   * - idle: no button down on the canvas
   * - pending: button is down but pointer hasn't moved DRAG_THRESHOLD_PX
   *   yet; releasing now is a click (no-op). Records the down point.
   * - active: pointer crossed the threshold; subsequent moves
   *   update the watermark anchor live.
   *
   * Stored in a ref because the handlers shouldn't trigger re-renders
   * just to flip states — only crossing into `active` and the
   * subsequent moves write to the watermark config.
   */
  type PointerState =
    | { kind: "idle" }
    | { kind: "pending"; startX: number; startY: number }
    | { kind: "active" };
  const pointerStateRef = useRef<PointerState>({ kind: "idle" });

  const selectedImage = useMemo(
    () => images.find((img) => img.path === selectedPath),
    [images, selectedPath]
  );
  const sourcePreviewPath = selectedImage?.previewPath ?? null;

  // Kick off WASM init exactly once. The promise inside
  // `ensureEngineReady` is shared, so this is cheap to call.
  useEffect(() => {
    let cancelled = false;
    ensureEngineReady()
      .then(() => {
        if (!cancelled) setWasmReady(true);
      })
      .catch((e) => {
        if (!cancelled) {
          setRenderError(
            `Failed to load Lumark engine: ${
              e instanceof Error ? e.message : String(e)
            }`
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load + downscale the source whenever the user picks a new
  // image. We intentionally KEEP the previous renderBuffer
  // visible while the new image decodes — this avoids a blank
  // canvas flash between images. The buffer is only cleared on
  // an explicit error or when the user deselects.
  useEffect(() => {
    setLoadError(null);
    setRenderError(null);
    if (!sourcePreviewPath) {
      setRenderBuffer(null);
      return;
    }

    let cancelled = false;
    const srcUrl = convertFileSrc(sourcePreviewPath);
    loadSourceAsRenderBuffer(srcUrl, MAX_RENDER_SHORT_EDGE)
      .then((rb) => {
        if (!cancelled) setRenderBuffer(rb);
      })
      .catch((e) => {
        if (!cancelled) {
          setRenderBuffer(null);
          setLoadError(e instanceof Error ? e.message : String(e));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sourcePreviewPath]);

  // Pointer-to-fraction translation for drag-to-position. The
  // canvas is CSS-scaled to fit the layout (max-width 100%,
  // max-height calc(100vh - 180px)), so we measure the on-screen
  // rect — not offsetX/Y — to derive the image fraction the user
  // is pointing at.
  const pushUndo = useCallback(() => {
    const pos = config.position;
    if (typeof pos === "object" && "custom" in pos) {
      const stack = undoStackRef.current;
      stack.push({ ...pos.custom });
      if (stack.length > UNDO_MAX) stack.shift();
    }
  }, [config.position]);

  // Golden-ratio + rule-of-thirds snap lines for drag-to-position.
  // φ ≈ 0.618; the four guide positions are at 1-φ and φ on each axis.
  const SNAP_LINES = [1 / 3, 2 / 3, 0.382, 0.618];
  const SNAP_RADIUS = 0.018;

  const snapToGuides = useCallback((raw: number): { val: number; snapped: boolean } => {
    for (const line of SNAP_LINES) {
      if (Math.abs(raw - line) < SNAP_RADIUS) {
        return { val: line, snapped: true };
      }
    }
    return { val: raw, snapped: false };
  }, []);

  const activeGuidesRef = useRef<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  const applyPointerToPosition = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const rawX = (clientX - rect.left) / rect.width;
      const rawY = (clientY - rect.top) / rect.height;
      const sx = snapToGuides(rawX);
      const sy = snapToGuides(rawY);
      activeGuidesRef.current = {
        x: sx.snapped ? sx.val : null,
        y: sy.snapped ? sy.val : null,
      };
      setConfig({ position: { custom: { x: sx.val, y: sy.val } } });
    },
    [setConfig, snapToGuides]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0) return;

      if (canvasPipetteTarget) {
        e.preventDefault();
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const px = Math.round((e.clientX - rect.left) * scaleX);
        const py = Math.round((e.clientY - rect.top) * scaleY);
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const pixel = ctx.getImageData(
          Math.max(0, Math.min(px, canvas.width - 1)),
          Math.max(0, Math.min(py, canvas.height - 1)),
          1,
          1
        ).data;
        const hex = `#${[pixel[0], pixel[1], pixel[2]]
          .map((c) => c.toString(16).padStart(2, "0"))
          .join("")}`;
        canvasPipetteTarget(hex);
        setCanvasPipetteTarget(null);
        return;
      }

      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      pointerStateRef.current = {
        kind: "pending",
        startX: e.clientX,
        startY: e.clientY,
      };
    },
    [canvasPipetteTarget, setCanvasPipetteTarget]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const state = pointerStateRef.current;
      if (state.kind === "idle") return;
      if (state.kind === "pending") {
        const dx = e.clientX - state.startX;
        const dy = e.clientY - state.startY;
        if (dx * dx + dy * dy < DRAG_THRESHOLD_PX * DRAG_THRESHOLD_PX) {
          return;
        }
        // Snapshot the pre-drag position only when the gesture
        // commits to a drag. Pushing on every pointerdown burned
        // undo slots on plain inspection clicks.
        pushUndo();
        pointerStateRef.current = { kind: "active" };
      }
      applyPointerToPosition(e.clientX, e.clientY);
    },
    [applyPointerToPosition, pushUndo]
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      pointerStateRef.current = { kind: "idle" };
      activeGuidesRef.current = { x: null, y: null };
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      // Refs don't trigger React renders, so the snap-guide lines
      // would linger until something else dirtied the overlay.
      // Paint once imperatively to clear them in the same frame
      // the user releases.
      drawOverlayRef.current?.();
    },
    []
  );

  // U2 + U14: Keyboard shortcuts for undo and nudge.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.target instanceof HTMLElement)) return;
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;

      const pos = config.position;
      const isCustom = typeof pos === "object" && "custom" in pos;

      // U2: Cmd/Ctrl+Z = undo custom anchor
      const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform ?? "");
      const primaryMod = isMac ? e.metaKey : e.ctrlKey;
      if (primaryMod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "z") {
        const stack = undoStackRef.current;
        if (stack.length > 0) {
          e.preventDefault();
          const prev = stack.pop()!;
          setConfig({ position: { custom: prev } });
        }
        return;
      }

      // U14: Alt+Arrow = nudge custom position
      if (e.altKey && !primaryMod && isCustom) {
        const step = e.shiftKey ? NUDGE_LARGE : NUDGE_SMALL;
        const { x, y } = (pos as { custom: { x: number; y: number } }).custom;
        let nx = x, ny = y;
        switch (e.key) {
          case "ArrowLeft":  nx -= step; break;
          case "ArrowRight": nx += step; break;
          case "ArrowUp":    ny -= step; break;
          case "ArrowDown":  ny += step; break;
          default: return;
        }
        e.preventDefault();
        pushUndo();
        setConfig({ position: { custom: { x: nx, y: ny } } });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [config.position, setConfig, pushUndo]);

  // Coalesce WASM renders to one per animation frame. Drag bursts
  // can push setConfig faster than a single render completes (15-40
  // ms per render on a 1000×667 buffer), so a synchronous render
  // per change piles up dropped frames. requestAnimationFrame
  // collapses bursts to the screen's refresh rate; the callback
  // reads the freshest inputs via the ref, so we always paint the
  // user's most recent state — never a stale snapshot.
  const renderInputsRef = useRef<{
    config: typeof config;
    imageWmConfig: typeof imageWmConfig;
    renderBuffer: RenderBuffer;
    wasmReady: boolean;
  } | null>(null);
  const frameIdRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    renderInputsRef.current = renderBuffer
      ? { config, imageWmConfig, renderBuffer, wasmReady }
      : null;

    if (frameIdRef.current !== null) return;
    if (!wasmReady || !renderBuffer || !canvasRef.current || logoPending || logoError) return;

    frameIdRef.current = requestAnimationFrame(() => {
      frameIdRef.current = null;
      const inputs = renderInputsRef.current;
      const currentAsset = usePreviewAssets.getState();
      if (!inputs || !inputs.wasmReady || !canvasRef.current || (inputs.imageWmConfig.enabled && (currentAsset.status !== "ready" || currentAsset.path !== useLumarkStore.getState().logoPath))) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      try {
        const out = renderWatermarkInWasm(
          inputs.renderBuffer.data,
          inputs.renderBuffer.width,
          inputs.renderBuffer.height,
          JSON.stringify(inputs.config),
          JSON.stringify(inputs.imageWmConfig)
        );
        const id = new ImageData(
          new Uint8ClampedArray(out.buffer, out.byteOffset, out.byteLength),
          inputs.renderBuffer.width,
          inputs.renderBuffer.height
        );
        canvas.width = inputs.renderBuffer.width;
        canvas.height = inputs.renderBuffer.height;
        ctx.putImageData(id, 0, 0);
        setRenderError(null);
      } catch (e) {
        setRenderError(e instanceof Error ? e.message : String(e));
      }
    });
  }, [wasmReady, renderBuffer, config, imageWmConfig, asset.revision, logoPending, logoError]);

  // Cancel any in-flight frame on unmount so we don't reach into a
  // dead canvas. Per-effect cleanup is intentionally NOT used —
  // cancelling on every config tick would mean fast drag bursts
  // produce zero frames.
  useEffect(() => {
    return () => {
      if (frameIdRef.current !== null) {
        cancelAnimationFrame(frameIdRef.current);
        frameIdRef.current = null;
      }
    };
  }, []);

  // U3: Watermark hover handle — dashed outline + corner handles.
  useEffect(() => {
    if (!renderBuffer || !wasmReady) {
      bboxRef.current = null;
      return;
    }
    const bbox = computeWatermarkBbox(
      renderBuffer.width,
      renderBuffer.height,
      JSON.stringify(config)
    );
    bboxRef.current = bbox;
  }, [renderBuffer, wasmReady, config]);

  const HANDLE_SIZE = 6;

  const drawOverlay = useCallback(() => {
    const overlay = overlayRef.current;
    const bbox = bboxRef.current;
    if (!overlay || !renderBuffer) return;
    overlay.width = renderBuffer.width;
    overlay.height = renderBuffer.height;
    const ctx = overlay.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, overlay.width, overlay.height);

    // Draw snap guide lines when dragging near golden-ratio / thirds.
    const guides = activeGuidesRef.current;
    if (guides.x !== null || guides.y !== null) {
      ctx.save();
      ctx.strokeStyle = "rgba(59, 130, 246, 0.5)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      if (guides.x !== null) {
        const gx = Math.round(guides.x * renderBuffer.width) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, renderBuffer.height);
        ctx.stroke();
      }
      if (guides.y !== null) {
        const gy = Math.round(guides.y * renderBuffer.height) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(renderBuffer.width, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!bbox || !hovering) return;

    const { x, y, w, h } = bbox;
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);

    ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.lineWidth = 1;
    const hs = HANDLE_SIZE;
    const corners = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
      ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
    }
    ctx.restore();
  }, [renderBuffer, hovering]);

  // Repaint the overlay whenever drawOverlay's inputs change OR
  // config changes. Adding `config` is what makes:
  //   - golden-ratio snap guides actually visible during drag
  //     (activeGuidesRef is written inside applyPointerToPosition,
  //     which also calls setConfig — so a config tick == a guide
  //     tick),
  //   - bbox hover handles follow the watermark instead of staying
  //     pinned at the position the user first hovered into.
  // The ref assignment lets handlePointerUp paint imperatively
  // when there's no config change to piggyback on.
  useEffect(() => {
    drawOverlayRef.current = drawOverlay;
    drawOverlay();
  }, [drawOverlay, config]);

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

  const errorDetail = (logoError ? t("imageWm.relink") : null) ?? renderError ?? loadError;
  const showError = errorDetail !== null;

  return (
    <div className="region-canvas relative flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 items-center justify-center px-8 pt-8 pb-4">
        {showError && (
          <div className="flex max-w-[420px] flex-col items-center gap-3 rounded-[var(--r-5)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] px-6 py-7 text-center shadow-[var(--depth-2)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--r-4)] bg-[hsl(var(--color-surface-2))] text-[hsl(var(--color-text-3))]">
              <ImageOff size={18} strokeWidth={1.6} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="t-h3">{t("preview.unavailableTitle")}</p>
              <p className="t-meta text-[12px] leading-[1.55]">
                {t("preview.unavailableBody")}
              </p>
              {errorDetail && (
                <p className="t-mono mt-1 text-[10.5px] leading-[1.5] text-[hsl(var(--color-text-3))]">
                  {errorDetail}
                </p>
              )}
            </div>
          </div>
        )}
        {renderBuffer ? (
          <div style={{ display: showError ? "none" : undefined }} className="relative inline-block max-h-full max-w-full overflow-hidden rounded-[var(--r-5)] bg-[hsl(var(--color-surface))] shadow-[0_8px_30px_hsl(0_0%_0%/0.12),0_2px_8px_hsl(0_0%_0%/0.08)] anim-canvas-fade">
            <div
              className="relative checkerboard"
              onMouseEnter={() => setHovering(true)}
              onMouseLeave={() => setHovering(false)}
            >
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                title={t("preview.dragHint")}
                className={`block max-h-[calc(100vh-180px)] max-w-full touch-none object-contain select-none ${canvasPipetteTarget ? "cursor-crosshair" : "cursor-move"}`}
                style={{
                  width: `${renderBuffer.width}px`,
                  height: `${renderBuffer.height}px`,
                  maxWidth: "100%",
                  maxHeight: "calc(100vh - 180px)",
                }}
              />
              <canvas
                ref={overlayRef}
                className="pointer-events-none absolute inset-0 block max-h-[calc(100vh-180px)] max-w-full object-contain"
                style={{
                  width: `${renderBuffer.width}px`,
                  height: `${renderBuffer.height}px`,
                  maxWidth: "100%",
                  maxHeight: "calc(100vh - 180px)",
                }}
              />
            </div>
          </div>
        ) : !showError ? (
          // First-time setup: WASM engine still booting and/or
          // the source preview is decoding. Subtle skeleton so
          // the canvas area doesn't look empty; the user sees
          // the app is doing something, not stuck.
          <div className="anim-fade flex h-[min(60vh,420px)] w-[min(70vw,640px)] items-center justify-center rounded-[var(--r-4)] border border-[hsl(var(--color-hairline-soft))] bg-[hsl(var(--color-surface-2))]">
            <div className="anim-shimmer flex flex-col items-center gap-2 text-[hsl(var(--color-text-4))]">
              <ImageIcon size={22} strokeWidth={1.2} />
              <span className="text-[11px]">
                {wasmReady
                  ? t("preview.preparing")
                  : t("preview.warmingEngine")}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {logoPending && <p role="status" className="t-meta px-6">{t("preview.preparing")}</p>}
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
