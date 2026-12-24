# Lumark — WYSIWYG contract

## TL;DR (current architecture — B.8 WASM in webview)

The watermark engine is a Rust library (`crates/engine`)
compiled to **two** targets that share **one source file**:

- **native** (used by `src-tauri` Tauri commands) — produces the
  final exported image at full source resolution.
- **wasm32** (used by `src/components/editor/PreviewCanvas.tsx`)
  — produces the live editor preview at clamped resolution
  (≤ 1000 px short edge) inside the webview, with zero IPC.

Because both paths call the same `engine::visible::render`
function with the same `VisibleConfig`, **pixel-perfect WYSIWYG
is structural, not aspirational**. There is no second renderer
to drift from. There is no CSS overlay, no `<img>` swap, no
Tauri IPC round-trip for previewing watermarks. The user sees
their edits reflected in a single frame (15-40 ms in WASM, no
debounce needed).

## Files

| Path | Role |
|---|---|
| `crates/engine/` | Engine library. Pure compute, no Tauri/fs in render path. Builds for both targets. |
| `crates/engine-wasm/` | Thin wasm-bindgen wrapper exporting `render_marks(rgba, w, h, visibleJson, logoJson, toneMap) -> rgba`. Output goes to `src/wasm-engine/` via `pnpm wasm:build`. |
| `src/wasm-engine/` | wasm-pack output: `.wasm` + `.js` loader + `.d.ts`. Committed to the repo (≈ 6.5 MB) so cloning + `pnpm install` is enough to run the app. |
| `src/lib/wasmEngine.ts` | Lazy bootstrap. `ensureEngineReady()` instantiates the WASM module once and warms the font cache. `renderMarksInWasm(...)` is the call site. |
| `src/components/editor/PreviewCanvas.tsx` | Canvas2D component. Decodes source preview JPG once to RGBA (clamped to ≤ 1000 px short edge), then calls WASM on every `visibleConfig` change. `putImageData` to the visible `<canvas>`. |
| `crates/engine/src/compose.rs` | `draw_marks`: text and logo in their fixed order. Preview, export and CLI all go through it. |
| `crates/engine/src/batch.rs` | Native batch export, used by the app and the CLI, at the source's full original resolution. |
| `scripts/check-parity.mjs` | `pnpm check:parity`: renders the same cases with the native engine and the committed WASM and compares every byte. |

## Architecture history

| Version | Approach | Problem | Replaced by |
|---|---|---|---|
| Pre-B.7 | CSS overlay only | 7 property-level mismatches with Rust (wrap, clamp, line-height, alignment, etc.). Preview lied about export. | Hot-fixes in B.6.1, B.6.2 closed most gaps; B.7 superseded entirely. |
| B.7 | Pure Rust render via Tauri IPC, ~200 ms per render | Unusably laggy — no feedback during interaction; watermark visibly absent during typing. | B.7.1 |
| B.7.1 | Hybrid CSS overlay (interaction) + Rust render (settle) | Perceptible visual swap ("flicker") between rasterizers. Also still slow. | B.7.2 |
| B.7.2 | Single Rust renderer optimized: cached source, render at display resolution, 50 ms debounce | Still ~150 ms perceived latency; watermark stale during slider drag; the watermark no longer displayed reliably during interaction. | B.7.3 |
| B.7.3 | CSS-overlay-only stabilization | Watermark visible + responsive, but only "close" WYSIWYG (subpixel rasterizer differences). | B.8 |
| **B.8** | **WASM engine in webview** | (current) — single renderer, zero IPC, 15-40 ms per render, pixel-perfect WYSIWYG. | — |

Nine architectural iterations later, the answer was the one
every serious in-browser image tool (Squoosh, Photopea, etc.)
already settled on: run the engine in the webview itself.

## What "WYSIWYG-guaranteed" means now

- **Position, proportion, size, alignment, line spacing,
  rotation, opacity, colour, overflow behaviour** — identical
  between preview and export, because both invoke the same
  `engine::visible::render` function with the same
  `VisibleConfig`.
- **Pixel-level antialiasing** — also identical, because the
  same `ab_glyph` rasterizer runs in both targets (native and
  WASM produce bit-identical output for the same input).
- **Automatic ink** — `ink: "auto"` chooses light or dark from a
  `ToneMap`, a small brightness grid. Native code computes it once from
  the original file and the preview receives the same grid. Computing it
  from the preview JPG instead could flip the choice on a borderline
  picture.
- **Colour** — settings are sRGB, like the preview canvas. A photo with
  another RGB profile keeps it in the export. The marks are drawn in sRGB
  there too, and only the pixels under them are translated back into the
  photo's profile (`crates/engine/src/color.rs`). Under a mark, colours
  outside sRGB are therefore reduced to sRGB, as the preview shows them.
- **Render resolution** — the only intentional difference.
  Preview clamps the source's short edge to ≤ 1000 px for
  speed (15-40 ms in WASM); export runs against the full
  source. The watermark itself scales proportionally
  (`min(w, h) / REFERENCE_EDGE = 1000`), so the visual result
  is identical at any resolution — only sharpness differs.

If the user zooms in on the export to inspect, they'll see
sharper glyph edges than in the preview (because the export is
higher-resolution), but the watermark's position, shape, and
relationship to the image is exactly what the preview showed.

## How the promise is checked

`pnpm check:parity` fails on a single differing byte. It also fails when
the engine changed but the committed WASM was not rebuilt. Two details
keep it exact: rotation computes its sine and cosine in `f64` and rounds
to `f32`, because `f32` trigonometry differs between platforms, and
coverage is accumulated in one-channel masks before any colour is mixed.

The check compares engines, not the whole app. Opening a file again
refreshes its preview, but a file edited on disk while it is open in
Lumark is exported in its new state without a new preview.

## Build & dev setup

Native:

```powershell
pnpm install
pnpm tauri dev
```

WASM (the first time, and after engine changes):

```powershell
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
pnpm wasm:build
```

`pnpm tauri build` and `pnpm dev` both expect
`src/wasm-engine/` to be present — the artifacts are committed
to the repo, but contributors editing `crates/engine/` need to
rebuild via `pnpm wasm:build` for their changes to land in the
live preview.

(Future improvement: a `predev` / `prebuild` hook running
wasm-pack automatically. Out of scope for v0.1 because cold
wasm-pack runs take ~90 s.)

## When to come back to this doc

- Adding a new visible-watermark feature (image watermark, tile
  mode, etc.): implement in `crates/engine/src/visible.rs` or
  alongside it. **Both** preview and export pick it up
  automatically once the engine ships. Rebuild WASM
  (`pnpm wasm:build`) and the native build.
- Touching `PreviewCanvas.tsx`: the renderer is now Canvas2D +
  WASM. CSS-based watermark code paths must NOT be reintroduced
  — they're the source of every parity bug that drove this
  refactor.
- Considering a third render path (e.g., GPU/WebGL for very
  large images): keep it in `crates/engine` with feature-gated
  bindings so it stays in lockstep with the native and WASM
  builds.

## Open-source tools surveyed (the references that informed B.8)

- **Squoosh** (Google) — image optimization in the browser via
  WASM-compiled C++/Rust codecs. Same code on the preview side
  and the "download" side.
- **Photopea** — full Photoshop clone in the browser. Single
  Canvas2D + custom rendering for editor and export.
- **fabric.js / Konva.js** — Canvas-based scene-graph libraries
  that power many web-based watermark / image-edit tools.
  Same canvas state powers preview AND export via
  `canvas.toDataURL()`.
- **Adobe Lightroom** — native, uses its own rendering engine
  for both the editor preview and the final export.
- **Watermarkly.com** — web-based watermark service that
  explicitly disclaims pixel-perfect preview: "the final
  output may differ slightly." We are now strictly better than
  this — Lumark's preview IS the engine output.

The common pattern across all four: **one renderer, used for
both preview and export.** No CSS-vs-engine split. Lumark v0.1
took six months and ten iterations to arrive at the same
conclusion.
