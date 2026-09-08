# Lumark — WYSIWYG contract

Updated 2026-09-08: the shared renderer is required; inputs matter too.
Logo previews now retain original logical dimensions and asset revisions
invalidate editor/thumbnail renders. `pnpm check:parity` compares 12 native
and WASM frames and requires zero differing RGBA channels on identical
inputs. See the [implementation checkpoint](session-2026-09-08-batch-confidence.md).

Cached source previews remain resized, white-flattened JPEGs. Export uses
original pixels and higher-resolution logos. These decoding/resolution
choices prevent a blanket pixel-for-pixel end-to-end guarantee. Required
real Tauri manual QA remains open for this checkpoint.

## TL;DR (current architecture — B.8 WASM in webview)

The watermark engine is a Rust library (`crates/engine`)
compiled to **two** targets that share **one source file**:

- **native** (used by `src-tauri` Tauri commands) — produces the
  final exported image at full source resolution.
- **wasm32** (used by `src/components/editor/PreviewCanvas.tsx`)
  — produces the live editor preview at clamped resolution
  (≤ 1000 px short edge) inside the webview, with zero IPC.

Both paths call the shared text and image-overlay renderer. There is no
CSS watermark renderer or native IPC round-trip for each watermark edit.
The frontend coalesces live renders with requestAnimationFrame; measured
latency depends on image dimensions, text, tiling and the host machine.
Historical timings below describe earlier measurements, not a current SLA.

## Files

| Path | Role |
|---|---|
| `crates/engine/` | Engine library. Pure compute, no Tauri/fs in render path. Builds for both targets. |
| `crates/engine-wasm/` | Thin wasm-bindgen wrapper exporting `render_watermark(rgba, w, h, configJson) -> rgba`. Output goes to `src/wasm-engine/` via `pnpm wasm:build`. |
| `src/wasm-engine/` | wasm-pack output: `.wasm` + `.js` loader + `.d.ts`. Committed to the repo (≈ 6.5 MB) so cloning + `pnpm install` is enough to run the app. |
| `src/lib/wasmEngine.ts` | Lazy bootstrap. `ensureEngineReady()` instantiates the WASM module once and warms the font cache. `renderWatermarkInWasm(...)` is the call site. |
| `src/components/editor/PreviewCanvas.tsx` | Canvas2D component. Decodes source preview JPG once to RGBA (clamped to ≤ 1000 px short edge), then calls WASM on every `visibleConfig` change. `putImageData` to the visible `<canvas>`. |
| `src-tauri/src/commands/batch.rs` | Native export commands. Same `engine::visible::render` call as the WASM path, but at the source's full original resolution. |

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

## What is verified

- Identical source/font/logo buffers and configuration produce identical
  native/WASM pixels in the 12 committed fixture cases.
- Layout uses the same REFERENCE_EDGE scaling and position model. Logo
  preview dimensions are explicit, separate from the reduced pixel buffer.
- The app owns logo loading across page changes; cancelled async loads
  cannot replace newer assets. Pending/error states are visible, and valid
  input can recover from a preview error.
- Preview resizing, JPEG compression, transparency flattening, and export
  encoding are outside the identical-input fixture guarantee. Real desktop
  preview/export comparisons remain required after renderer/asset changes.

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
pnpm check:parity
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
