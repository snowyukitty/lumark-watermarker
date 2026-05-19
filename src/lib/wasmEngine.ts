/* ============================================================
   Lumark — WASM engine bootstrap.

   Wraps the wasm-pack output so the rest of the app imports a
   single, ergonomic interface and doesn't think about
   instantiation, font init, or the wasm-bindgen `init()` dance.

   Loaded lazily on first use. Subsequent calls reuse the same
   module — no re-init.
   ============================================================ */

import init, {
  init_fonts,
  render_watermark,
  set_latin_bold_font,
} from "../wasm-engine/lumark_engine.js";
import { loadOptionalLatinBoldFont } from "./tauri";

let readyPromise: Promise<void> | null = null;

/**
 * Resolve when the WASM module is loaded and the embedded font
 * cache is warm. Safe to call from many places — only the first
 * call actually triggers `init()`.
 */
export function ensureEngineReady(): Promise<void> {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    await init();
    try {
      const boldBytes = await loadOptionalLatinBoldFont();
      if (boldBytes && boldBytes.length > 0) {
        set_latin_bold_font(new Uint8Array(boldBytes));
      }
    } catch (e) {
      // Optional font parity must never block the editor. If the
      // command is unavailable (plain browser dev) or the drop-in is
      // invalid, both sides still have the synthetic-bold fallback.
      console.warn(
        "[lumark] optional Inter Bold was not loaded for WASM preview",
        e
      );
    }
    init_fonts();
  })();
  return readyPromise;
}

/**
 * Render the watermark for one preview frame, in-webview, with
 * zero IPC. Synchronous after `ensureEngineReady()` has
 * resolved.
 *
 * `sourceRgba` is the canvas pixel buffer from a Canvas2D
 * `getImageData(...).data` call. `width × height` must match
 * `sourceRgba.length / 4`. `configJson` is the serialized
 * `VisibleWatermarkConfig` (camelCase keys — the Rust side
 * deserializes via serde with `rename_all = "camelCase"`).
 *
 * Returns the rendered RGBA bytes, same shape, ready for
 * `putImageData`.
 */
export function renderWatermarkInWasm(
  sourceRgba: Uint8Array,
  width: number,
  height: number,
  configJson: string
): Uint8Array {
  return render_watermark(sourceRgba, width, height, configJson);
}
