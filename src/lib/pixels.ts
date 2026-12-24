/* ============================================================
   Lumark — Pixels for the preview renderer
   ============================================================ */
import type { ImageWatermarkConfig, VisibleWatermarkConfig } from "./types";
import { computeWatermarkBbox, renderMarksInWasm, undrawableCharacters } from "./wasmEngine";

/** RGBA bytes of one picture at preview size. */
export interface Pixels {
  data: Uint8Array;
  width: number;
  height: number;
}

/**
 * Load a cached preview file and shrink it so its short edge is at most
 * `maxShortEdge` pixels.
 *
 * Uses `fetch` + `createImageBitmap` rather than an `<img>` element: an
 * image from the asset protocol taints the canvas, and `getImageData`
 * then throws a `SecurityError`. A bitmap built from bytes has no origin.
 */
export async function loadPixels(url: string, maxShortEdge: number): Promise<Pixels> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not read the preview file: HTTP ${response.status}`);
  }
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const scale = Math.min(1, maxShortEdge / Math.min(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Could not get a 2D context");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    return {
      data: new Uint8Array(context.getImageData(0, 0, width, height).data.buffer),
      width,
      height,
    };
  } finally {
    bitmap.close();
  }
}

/**
 * Draw `pixels` with its marks onto `canvas`.
 *
 * `toneMap` is `ImageItem.toneMap`. Leave it out only for pictures that
 * have no original file, such as the built-in samples.
 *
 * Text the engine cannot draw is left out here instead of failing the
 * whole picture. The text field reports it and export refuses it.
 */
export function paintMarks(
  canvas: HTMLCanvasElement,
  pixels: Pixels,
  config: VisibleWatermarkConfig,
  logo: ImageWatermarkConfig | null,
  toneMap: Uint8Array = new Uint8Array()
): void {
  const drawable = undrawableCharacters(config.visibleMarkText) === "";
  const out = renderMarksInWasm(
    pixels,
    drawable ? config : { ...config, visibleMarkText: "" },
    logo,
    toneMap
  );
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  canvas
    .getContext("2d")
    ?.putImageData(
      new ImageData(new Uint8ClampedArray(out), pixels.width, pixels.height),
      0,
      0
    );
}

function enlarged(config: VisibleWatermarkConfig, factor: number): VisibleWatermarkConfig {
  const grow = (value: number) => Math.max(0, Math.round(value * factor));
  return {
    ...config,
    fontSize: grow(config.fontSize),
    margin: grow(config.margin),
    strokeWidth: grow(config.strokeWidth),
    tile: { ...config.tile, spacing: grow(config.tile.spacing) },
  };
}

/**
 * The same mark drawn larger, for samples a few dozen pixels tall where
 * its true size would be unreadable. Grows by `factor`, or less when the
 * text would no longer fit across the picture.
 */
export function legibleSample(
  config: VisibleWatermarkConfig,
  pixels: Pixels,
  factor: number
): VisibleWatermarkConfig {
  // A pattern is recognised by its rhythm, so it needs several marks in
  // view more than it needs large letters.
  if (config.tile.enabled) factor = Math.min(factor, 2);
  const single = { ...config, tile: { ...config.tile, enabled: false } };
  const box = computeWatermarkBbox(pixels.width, pixels.height, enlarged(single, factor));
  const room = pixels.width * (config.tile.enabled ? 0.4 : 0.9);
  return enlarged(config, box && box.w > room ? (factor * room) / box.w : factor);
}
