# Lumark — WYSIWYG contract

## TL;DR (current architecture — B.7.2 single fast renderer)

**There is one render path.** Every preview pixel comes from the
Rust engine (`engine::visible::render`), invoked via
`render_live_preview` and displayed as an `<img>` element. There
is **no CSS overlay**, no second rasterizer, no swap, no jank.

The same engine renders the preset chips on the Presets page and
the actual export. **One source of truth visually, always.**

For this single-renderer architecture to feel responsive rather
than laggy, the Rust pipeline is heavily optimized:

1. **Decoded source cache** (`LivePreviewState` Tauri managed
   state): in-memory map of decoded RGBA source images keyed by
   `(path, mtime, target_short_edge)`. Eliminates the 30-50 ms
   JPG decode on every render after the first.
2. **Render at display resolution, not source resolution.** The
   frontend sends `displayShortEdge` (from `ResizeObserver` on
   the displayed `<img>`). The engine renders at this size
   instead of the source JPG's full size (e.g., 800 × 600
   instead of 2000 × 1500). Render is 4-6× faster. The
   watermark engine scales everything by `min(w, h) /
   REFERENCE_EDGE = 1000`, so rendering at display resolution
   and rendering at source resolution produce **visually
   identical** output — the only difference is wasted CPU.
3. **Disk-cached output JPGs.** Identical config returns
   instantly via file-exists check.

Typical re-render round-trip: ~60-100 ms.
Debounce in `PreviewCanvas.tsx`: 50 ms — just enough to batch
fast keystroke / slider bursts.
User-perceived latency: ~110-150 ms from keystroke to visible
swap. The browser holds the previous frame on the `<img>`
element until the new src loads, so the swap is atomic — no
flash to blank.

## WYSIWYG guarantee

The preview the user sees is the engine's output. Click Export,
get the engine's output at full source resolution. The only
difference between preview and export is **resolution** — the
preview renders at display resolution (~600-1200 px), the
export renders at full source resolution (often 2000+ px).
Watermark proportions, position, rotation, opacity, colour,
alignment, line spacing, overflow behaviour — all identical
because both go through the same `engine::visible::render`
call with the same `VisibleConfig`.

This means there is **no possible CSS-vs-Rust drift** for the
editor preview, because there is no CSS rasterizer involved.

## Why the previous architectures didn't work

The journey to get here:

| Version | Architecture | Problem | Replaced by |
|---|---|---|---|
| Pre-B.7 | CSS overlay only | Seven property-by-property mismatches with Rust (see history table below) — preview lied about wrap, position, line-spacing, alignment | B.7 |
| B.7 | Pure Rust render, no CSS | No visual feedback during interaction → "卡到無法使用" | B.7.1 |
| B.7.1 | Hybrid (CSS overlay during edit, Rust on settle) | Visible swap between rasterizers ("變來變去") + still slow | B.7.2 |
| B.7.2 | Single Rust renderer + heavy optimization | (current) | — |

## What "WYSIWYG-guaranteed" means here

| Property | Where it is decided |
|---|---|
| font (Latin / CJK) | `engine::fonts::Fonts::font_for` |
| font weight (synthetic / real Inter Bold drop-in) | `engine::fonts::Fonts::bold_font_for` + `engine::visible::render_bold_text_buffer` |
| font size (proportional scaling) | `engine::visible::scale_to_image` |
| color | `engine::visible::parse_hex_color` |
| opacity | `engine::visible::render_bold_text_buffer` (alpha-scale pass) |
| rotation | `engine::visible::render` (`rotate_about_center` on a square buffer) |
| 9-grid position anchor | `engine::visible::compute_position` |
| margin | `engine::visible::scale_to_image` + `compute_position` |
| overflow behaviour for wide / tall text | `compute_position` returns the raw origin; rasterizer clips |
| text wrap | `engine::visible::draw_lines_onto` — splits on `\n` only, never on words |
| per-line horizontal alignment | `draw_lines_onto` — anchored: *Left → left-align, *Center → center, *Right → right-align |
| line spacing | `engine::visible::measure_block` — line_height = font_size (1.0 multiplier) |
| text-shadow | none. Engine renders text exactly once at the user's opacity. |

Every one of these is implemented exactly once, in the engine.
The preview shows what the engine produced. There is no second
implementation to disagree with the first.

## Resolution caveat (the one thing that's NOT 1:1)

The live preview renders against the source image's cached
**preview JPG** — at most 2000 px on the longest edge. The
export renders against the source image's **original** file at
its full resolution.

This means:

- The engine math (`scale_to_image`, `compute_position`,
  per-line alignment, rotation pivot, etc.) is identical on both
  paths — proportionally scaled to whichever input it sees.
- The watermark therefore occupies **the same proportional area
  and shape** in both the preview and the export.
- Pixel-exact byte-for-byte identity is NOT guaranteed because:
  - The preview was rendered at one resolution, the export at
    another. Glyph rasterization at different pixel sizes
    produces slightly different antialiasing edges.
  - The preview is a JPG (lossy); the export may be a PNG
    (lossless) or a JPG of the user's chosen quality.
- Visual identity at the precision the human eye cares about
  **is** guaranteed: same font, same position, same rotation,
  same colour, same opacity, same per-line alignment, same line
  spacing, same overflow behaviour. The preview cannot lie about
  any of those any more, because both paths run the same code.

If full byte-for-byte identity is ever needed (it isn't today),
the engine can render at full resolution for the preview too;
the cost is ~200 ms instead of ~50 ms per render. Not done in
v0.1 because the visual identity already achieved is what users
care about, and 50 ms is cheap.

## History — why this architecture exists

Lumark v0.1 originally drew the watermark in the live preview
using a CSS overlay `<div>` on top of the cached preview JPG.
That meant the user was looking at the **browser's Skia
rasterizer** while the export ran through **`ab_glyph` +
`imageproc`** — two completely different rendering pipelines.

Property-by-property parity bugs accumulated:

| Mismatch | CSS value | Rust value | Symptom | Fix commit |
|---|---|---|---|---|
| Font size scaling | absolute px | absolute px until B.3a | Text wildly different size in export vs preview | `5f8b730` (B.3a) introduced `REFERENCE_EDGE = 1000` on both sides |
| Rotation | CSS rotate() | preview-only until B.3b | Export was always upright regardless of slider | `a699f4d` (B.3b) added `rotate_about_center` |
| Font weight | `font-weight: 700` | ab_glyph regular axis | Exported text noticeably thinner | `c936e2b` (B.3c) added synthetic bold + optional Inter-Bold drop-in |
| Word wrap | `white-space: pre-line` + `maxWidth` + `overflowWrap: break-word` | `split('\n')` only | Long text wrapped in preview, overflowed image in export | `2b5f76e` |
| Overflow position | `translate(-50%, -50%)` (centered overflow) | `.max(0)` clamp (origin shifted to left edge) | Overflowing text positioned differently | `2b5f76e` |
| Line spacing | `line-height: 1.2` | `line_height = scale.y` (1.0) | Multi-line text 20 % further apart in preview | `931c4fb` |
| Per-line alignment | `text-align: center` uniformly | per-position (Left/Center/Right per anchor) | Multi-line text at *Left / *Right anchors centered in preview but anchor-aligned in export | `931c4fb` |
| Rasterizer-level differences (antialiasing, hinting, kerning) | Skia | ab_glyph | Edges of glyphs subtly different even after every property is matched | `79eb8fa` (B.7) replaced CSS overlay with Rust render entirely; `B.7.1` made it hybrid for responsiveness |
| Editor responsiveness | n/a — CSS overlay was instant | 300 ms debounce + 50–100 ms render = ~400 ms perceived latency | Typing / dragging felt "almost unusable"; user got no feedback until Rust render landed | `B.7.1` hybrid: CSS overlay back during interaction, Rust render swaps in at settle |

Nine issues over the lifecycle of v0.1. Each one shipped because
the **process** was wrong: we documented parity for the symptoms
that had been reported, not as a complete enumeration of every
visible degree of freedom. Even the systematic audit in
`931c4fb` — which fixed line-height and per-line alignment in
one go — could not have caught **rasterizer-level differences**:
antialiasing, subpixel positioning, glyph hinting, kerning
implementation, font feature handling. Those are not fixable by
property matching, because they're inherent to running two
different rasterizers.

B.7 is the correct fix: stop running two rasterizers. Run one.
Use it on both sides. There is now no contract to maintain
because there is no second implementation to drift from.

## When to come back to this doc

- Adding a new property to `VisibleWatermarkConfig` (e.g.
  letter-spacing slider, stroke outline, image watermark, tile
  mode): the engine implements it in `engine::visible.rs`; both
  preview and export pick it up automatically because they share
  the same code. Update the table above with the new property
  and where it lives.
- Adding a NEW preview surface (e.g. a thumbnail strip showing
  every loaded image with the watermark applied): use the engine
  via a similar `render_*_preview` command. Do NOT introduce a
  CSS-based watermark renderer ever again — that's what got us
  here.
- Considering a "live as you drag" preview that doesn't wait for
  debounce: the only honest way is to render every intermediate
  state through the engine. That's expensive at slider-pixel
  granularity. The current 300 ms debounce is a deliberate
  compromise; reducing it should be a measured perf choice, not
  a step back toward CSS rendering.

## Open-source watermark tools surveyed

The decision to render the preview through the export engine
isn't novel — it's how every serious watermark / batch image tool
works:

- **Adobe Lightroom Watermark Editor** — preview is the actual
  render engine running at preview resolution, debounced on
  slider release. Same engine renders the final export.
- **PhotoBulk** (Mac) — preview re-renders through the actual
  pipeline; preview thumbnails for each loaded image refresh on
  config change.
- **uMark** — preview is generated by the same render engine the
  batch processor uses.
- **Visual Watermark** — same.

The few tools that DO use a CSS / Canvas2D overlay for live
preview (some web-based ones) explicitly disclaim WYSIWYG and
require a "preview render" button for the actual export
representation. Lumark is local-first and the engine is fast
enough to render live; we get to do this the right way.
