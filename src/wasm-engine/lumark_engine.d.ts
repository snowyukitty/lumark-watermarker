/* tslint:disable */
/* eslint-disable */

/**
 * Clear the cached overlay image.
 */
export function clear_watermark_image(): void;

/**
 * Compute the watermark bounding box without rendering pixels.
 * Returns a JSON string `{"x":…,"y":…,"w":…,"h":…}` or `null`
 * for tile mode / empty text.
 */
export function compute_bbox(image_w: number, image_h: number, config_json: string): any;

/**
 * Pre-warm the font cache. Optional but nice — call once on
 * app startup so the first real `render_watermark` doesn't pay
 * the (~10 ms) font-parse cost.
 */
export function init_fonts(): void;

/**
 * Render the watermark for one preview frame and return RGBA
 * bytes.
 *
 * `source_rgba` MUST be a valid `width × height × 4` RGBA8
 * buffer (the frontend gets it via Canvas2D `getImageData`).
 * `config_json` is the serialized `VisibleWatermarkConfig` from
 * the frontend (TypeScript camelCase, matches the Rust
 * `VisibleConfig` deserializer via `#[serde(rename_all =
 * "camelCase")]`).
 *
 * Returns the rendered RGBA bytes in the same `width × height`
 * shape, ready to feed into `ImageData` and `putImageData` on a
 * canvas. The browser handles the display from there — no
 * `<img>` tag, no asset protocol, no Tauri IPC, no disk I/O.
 */
export function render_watermark(source_rgba: Uint8Array, width: number, height: number, config_json: string): Uint8Array;

/**
 * Render visible text watermark AND optional image overlay in
 * one pass. Returns RGBA bytes ready for `putImageData`.
 *
 * `image_wm_config_json` can be an empty string to skip the
 * image overlay (backward compatible with callers that only
 * have text).
 */
export function render_watermark_v2(source_rgba: Uint8Array, width: number, height: number, visible_config_json: string, image_wm_config_json: string): Uint8Array;

/**
 * Install optional Inter Bold bytes into the WASM font cache.
 *
 * Native export can discover `Inter-Bold.ttf` from the resources
 * directory at runtime. WASM has no filesystem, so the frontend asks
 * Tauri for the same validated bytes once during bootstrap and calls
 * this function before `init_fonts()`. If the user has not provided a
 * drop-in, the frontend simply skips this call and both preview/export
 * use synthetic bold.
 */
export function set_latin_bold_font(bytes: Uint8Array): void;

/**
 * Store a decoded RGBA overlay image in the WASM-side cache.
 *
 * The frontend decodes the logo via Canvas2D (faster than
 * shipping a PNG decoder into WASM) and passes raw RGBA bytes
 * here. The image is reused across `render_watermark_v2` calls
 * until replaced or cleared.
 */
export function set_watermark_image(rgba_bytes: Uint8Array, width: number, height: number): void;

export function set_watermark_image_with_dimensions(rgba_bytes: Uint8Array, width: number, height: number, original_width: number, original_height: number): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly clear_watermark_image: () => void;
    readonly compute_bbox: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly init_fonts: () => [number, number];
    readonly render_watermark: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly render_watermark_v2: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number, number];
    readonly set_latin_bold_font: (a: number, b: number) => [number, number];
    readonly set_watermark_image: (a: number, b: number, c: number, d: number) => [number, number];
    readonly set_watermark_image_with_dimensions: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
