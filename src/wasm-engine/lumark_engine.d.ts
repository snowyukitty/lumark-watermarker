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
 * app startup so the first real render doesn't pay
 * the (~10 ms) font-parse cost.
 */
export function init_fonts(): void;

/**
 * Draw the logo and the visible text for one preview frame and return
 * RGBA bytes ready for `putImageData`.
 *
 * `source_rgba` must hold `width × height × 4` bytes, as Canvas2D
 * `getImageData` returns them. `tone_map` is the grid the native loader
 * computed from the original file (see `lumark_engine::tone`); pass an
 * empty slice when there is no original, and automatic ink is chosen
 * from `source_rgba` itself. `image_wm_config_json` may be empty to
 * skip the logo.
 */
export function render_marks(source_rgba: Uint8Array, width: number, height: number, visible_config_json: string, image_wm_config_json: string, tone_map: Uint8Array): Uint8Array;

/**
 * Install optional Inter Bold bytes into the WASM font cache.
 *
 * Native export can discover `Inter-Bold.ttf` from the resources
 * directory at runtime. WASM has no filesystem, so the frontend asks
 * Tauri for the same validated bytes once during bootstrap and calls
 * this function before `init_fonts()`. If the user has not provided a
 * drop-in, the frontend simply skips this call and both preview and
 * export use the built-in weight.
 */
export function set_latin_bold_font(bytes: Uint8Array): void;

/**
 * Store a decoded RGBA overlay image in the WASM-side cache.
 *
 * The frontend decodes the logo via Canvas2D (faster than
 * shipping a PNG decoder into WASM) and passes raw RGBA bytes
 * here. The image is reused across `render_marks` calls
 * until replaced or cleared.
 */
export function set_watermark_image(rgba_bytes: Uint8Array, width: number, height: number): void;

/**
 * Characters of `text` that no bundled font can draw, without repeats.
 * Empty when the text is safe. Export refuses such text, so the editor
 * uses this to say so while the user is still typing.
 */
export function undrawable_characters(text: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly clear_watermark_image: () => void;
    readonly compute_bbox: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly init_fonts: () => [number, number];
    readonly render_marks: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number, number];
    readonly set_latin_bold_font: (a: number, b: number) => [number, number];
    readonly set_watermark_image: (a: number, b: number, c: number, d: number) => [number, number];
    readonly undrawable_characters: (a: number, b: number) => [number, number, number, number];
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
