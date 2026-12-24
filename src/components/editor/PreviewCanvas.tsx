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
import { ensureEngineReady, computeWatermarkBbox } from "../../lib/wasmEngine";
import type { WatermarkBbox } from "../../lib/wasmEngine";
import { loadPixels, paintMarks } from "../../lib/pixels";
import type { Pixels } from "../../lib/pixels";
import { formatFileSize } from "../../lib/utils";
import { describeError } from "../../lib/errors";
import { useT } from "../../lib/i18n";
import { ImageOff, ImageIcon, TriangleAlert } from "lucide-react";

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

/** Pixels and tone map of one picture, kept together so that switching
 *  pictures can never pair one with the other's. */
interface RenderBuffer extends Pixels {
  toneMap: Uint8Array;
}

/** Fractional steps for moving the mark with the arrow keys. */
const NUDGE_SMALL = 0.005;
const NUDGE_LARGE = 0.03;

const UNDO_MAX = 8;

/** The mark's center stays on the picture, so it cannot get lost. */
const inside = (value: number) => Math.min(1, Math.max(0, value));

export const PreviewCanvas: React.FC = () => {
  const selectedPath = useLumarkStore((s) => s.selectedImagePath);
  const images = useLumarkStore((s) => s.images);
  const globalConfig = useLumarkStore((s) => s.visibleConfig);
  const imageOverrides = useLumarkStore((s) => s.imageOverrides);
  const imageWmConfig = useLumarkStore((s) => s.imageWatermarkConfig);
  const logoRevision = useLumarkStore((s) => s.logoRevision);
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
  const language = useLumarkStore((s) => s.settings.language);

  const canvasPipetteTarget = useLumarkStore((s) => s.canvasPipetteTarget);
  const setCanvasPipetteTarget = useLumarkStore((s) => s.setCanvasPipetteTarget);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderBuffer, setRenderBuffer] = useState<RenderBuffer | null>(null);
  const [wasmReady, setWasmReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const [hovering, setHovering] = useState(false);
  // True when part of the mark lies outside the picture.
  const [cutOff, setCutOff] = useState(false);
  const bboxRef = useRef<WatermarkBbox | null>(null);
  // Imperative handle so pointerup can clear snap guides in the
  // same frame it fires. The ref is populated by the effect that
  // owns drawOverlay below.
  const drawOverlayRef = useRef<(() => void) | null>(null);

  // U2: Undo ring buffer for Custom anchor positions.
  const undoStackRef = useRef<{ x: number; y: number }[]>([]);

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
  const toneMap = selectedImage?.toneMap;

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
    if (!sourcePreviewPath || !toneMap) {
      setRenderBuffer(null);
      return;
    }

    let cancelled = false;
    const srcUrl = convertFileSrc(sourcePreviewPath);
    loadPixels(srcUrl, MAX_RENDER_SHORT_EDGE)
      .then((pixels) => {
        if (!cancelled) setRenderBuffer({ ...pixels, toneMap });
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
  }, [sourcePreviewPath, toneMap]);

  // Pointer-to-fraction translation for drag-to-position. The
  // canvas is CSS-scaled to fit the layout, so we measure the on-screen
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
      // The pointer may leave the picture, the mark's center may not.
      const rawX = inside((clientX - rect.left) / rect.width);
      const rawY = inside((clientY - rect.top) / rect.height);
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

      // U14: arrows move the mark, with Alt anywhere in the window or on
      // their own while the preview has keyboard focus.
      const onCanvas = e.target === canvasRef.current;
      if ((!e.altKey && !onCanvas) || primaryMod || config.tile.enabled) return;
      const step = e.shiftKey ? NUDGE_LARGE : NUDGE_SMALL;
      const move = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      }[e.key];
      const box = bboxRef.current;
      if (!move || (!isCustom && (!box || !renderBuffer))) return;
      e.preventDefault();
      // Coming from a grid anchor, start from where the mark is now.
      const from = isCustom
        ? pos.custom
        : {
            x: (box!.x + box!.w / 2) / renderBuffer!.width,
            y: (box!.y + box!.h / 2) / renderBuffer!.height,
          };
      pushUndo();
      setConfig({
        position: { custom: { x: inside(from.x + move[0]), y: inside(from.y + move[1]) } },
      });
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [config.position, config.tile.enabled, renderBuffer, setConfig, pushUndo]);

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
    if (!wasmReady || !renderBuffer || !canvasRef.current) return;

    frameIdRef.current = requestAnimationFrame(() => {
      frameIdRef.current = null;
      const inputs = renderInputsRef.current;
      if (!inputs || !inputs.wasmReady || !canvasRef.current) return;
      try {
        paintMarks(
          canvasRef.current,
          inputs.renderBuffer,
          inputs.config,
          inputs.imageWmConfig,
          inputs.renderBuffer.toneMap
        );
        setRenderError(null);
      } catch (e) {
        setRenderError(e instanceof Error ? e.message : String(e));
      }
    });
  }, [wasmReady, renderBuffer, config, imageWmConfig, logoRevision]);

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
      setCutOff(false);
      return;
    }
    const bbox = computeWatermarkBbox(
      renderBuffer.width,
      renderBuffer.height,
      config
    );
    bboxRef.current = bbox;
    // The box is rounded outwards, so allow a pixel or two.
    setCutOff(
      bbox !== null &&
        (bbox.x < -2 ||
          bbox.y < -2 ||
          bbox.x + bbox.w > renderBuffer.width + 2 ||
          bbox.y + bbox.h > renderBuffer.height + 2)
    );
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

  const showError = renderError !== null || loadError !== null;

  return (
    <div className="region-canvas relative flex min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 flex-col px-8 pt-8 pb-4">
      <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
        {showError && (
          <div role="alert" className="flex max-w-[420px] flex-col items-center gap-3 rounded-[var(--r-5)] border border-[hsl(var(--color-hairline))] bg-[hsl(var(--color-surface))] px-6 py-7 text-center shadow-[var(--depth-2)]">
            <div className="flex h-10 w-10 items-center justify-center rounded-[var(--r-4)] bg-[hsl(var(--color-surface-2))] text-[hsl(var(--color-text-3))]">
              <ImageOff size={18} strokeWidth={1.6} />
            </div>
            <div className="flex flex-col gap-1">
              <p className="t-h3">{t("preview.unavailableTitle")}</p>
              <p className="t-meta text-[12px] leading-[1.55]">
                {/* A render error comes from the settings and stops the
                    export as well; a load error does not. */}
                {renderError === null
                  ? t("preview.unavailableBody")
                  : describeError(language, renderError)}
              </p>
              {renderError === null && (
                <p className="t-mono mt-1 text-[10.5px] leading-[1.5] text-[hsl(var(--color-text-3))]">
                  {loadError}
                </p>
              )}
            </div>
          </div>
        )}
        {renderBuffer ? (
          // The box has exactly the picture's proportions, so pointer
          // positions map to picture positions with no empty bands. It
          // stays mounted during a render error, so that the next change
          // can be painted and clears the error.
          <div
            hidden={showError}
            className="checkerboard relative overflow-hidden rounded-[var(--r-4)] shadow-[0_8px_30px_hsl(0_0%_0%/0.12),0_2px_8px_hsl(0_0%_0%/0.08)] anim-canvas-fade focus-within:[box-shadow:var(--ring-focus)]"
            style={{
              aspectRatio: `${renderBuffer.width} / ${renderBuffer.height}`,
              width: `min(100cqw, ${renderBuffer.width}px, calc(100cqh * ${
                renderBuffer.width / renderBuffer.height
              }))`,
            }}
            onMouseEnter={() => setHovering(true)}
            onMouseLeave={() => setHovering(false)}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onFocus={() => setHovering(true)}
              onBlur={() => setHovering(false)}
              tabIndex={0}
              role="application"
              aria-label={`${selectedImage.name}. ${t("preview.moveHint")}`}
              title={t("preview.dragHint")}
              className={`block h-full w-full touch-none select-none outline-none ${
                canvasPipetteTarget ? "cursor-crosshair" : "cursor-move"
              }`}
            />
            <canvas
              ref={overlayRef}
              aria-hidden
              className="pointer-events-none absolute inset-0 block h-full w-full"
            />
          </div>
        ) : showError ? null : (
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
        )}
      </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 px-6 pb-4 pt-1">
        <p className="t-meta min-w-0 truncate text-[11.5px] font-medium text-[hsl(var(--color-text-2))]">
          {selectedImage.name}
        </p>
        {cutOff && (
          <p
            role="status"
            className="flex min-w-0 shrink items-center gap-1.5 text-[11.5px] text-[hsl(var(--color-text-2))]"
          >
            <TriangleAlert size={12} strokeWidth={1.8} className="shrink-0" />
            <span className="truncate">{t("preview.cutOff")}</span>
          </p>
        )}
        <p className="t-num shrink-0 text-[11px] text-[hsl(var(--color-text-3))]">
          {selectedImage.width} × {selectedImage.height} ·{" "}
          {formatFileSize(selectedImage.size)}
        </p>
      </div>
    </div>
  );
};
