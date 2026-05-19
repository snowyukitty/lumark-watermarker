# Lumark — WYSIWYG contract

## TL;DR (current architecture — B.7.1 hybrid)

The editor preview uses a **hybrid of two render paths**:

- **During interaction** (config recently changed, < 300 ms ago):
  CSS overlay drawn on top of the source preview JPG. Instant
  visual feedback as the user types or drags sliders. Close to
  the export, NOT pixel-perfect (CSS uses the browser's Skia
  rasterizer; the export uses `ab_glyph`).
- **Settled** (config unchanged for ≥ 300 ms AND the Rust render
  has landed): the Rust-engine-rendered JPG layered on top of
  the source. **This** is the WYSIWYG-guaranteed preview: it
  was produced by the same `engine::visible::render` call the
  export uses. Pixel-by-pixel match with the export, modulo
  source-resolution differences (preview JPG ≤ 2000 px on
  longest edge; export at full original resolution).

The transition is silent and automatic. Editing → CSS overlay.
Stop → Rust render swaps in. Edit again → CSS overlay returns.
The user never has to know there are two modes.

**WYSIWYG promise**: the last preview the user sees before
clicking Export is the Rust-rendered version, which matches the
export. The fast CSS approximation visible during interaction
makes no commitment beyond "this is roughly where it lands" —
the user gets pixel-true confirmation as soon as they stop
moving sliders.

This is the same pattern Lightroom, PhotoBulk, uMark, and Visual
Watermark all use. A "Rust render every frame" approach (B.7
before this hybrid was added) is technically purer but feels
"卡到無法使用" — almost unusable — because there is no immediate
visual feedback during typing or dragging.

Files involved:

- `src-tauri/src/commands/live_preview.rs` — the Rust render
  command. Source: cached preview JPG (≤ 2000 px on longest
  edge). Cache: `$APPCACHE/com.lumark.app/live-previews/<hash>.jpg`.
- `src-tauri/src/commands/preset_previews.rs` — preset chip
  renders, same engine, generated gradient sample.
- `src-tauri/src/engine/visible.rs` — the engine itself, the
  single source of truth for what a settled watermark looks
  like.
- `src/components/editor/PreviewCanvas.tsx` — the hybrid state
  machine: `pendingRender` flag tracks whether we're in the
  interaction window; `renderedPath` holds the latest Rust
  result; display swaps automatically.

## Why the interaction-time CSS overlay still has property fixes

Even though the CSS overlay is a "fast approximation", it must
look as close to the settled Rust render as possible — otherwise
the user sees a jarring jump every time they stop editing. The
overlay therefore mirrors every property fix the engine has:

- `white-space: pre` (engine splits on `\n` only, no word wrap)
- `line-height: 1` (engine's line_height = font_size, multiplier 1.0)
- `text-align: positionToTextAlign(position)` (engine's per-line
  alignment is anchored: *Left → left, *Center → center, *Right → right)
- No `maxWidth`, no `overflowWrap` (engine doesn't word-wrap)
- No text-shadow (engine doesn't draw one)
- `font-weight: 700` (engine uses Inter-Bold drop-in or synthetic)
- `font-size: slider × displayShortEdge / REFERENCE_EDGE` (engine's
  `scale_to_image` formula)
- `margin: slider × displayShortEdge / REFERENCE_EDGE` (same)
- `transform: rotate(N deg)` around centre (engine rotates the
  text buffer around its centre too)

The CSS overlay's residual differences vs the Rust render are:
- Antialiasing edges (Skia vs ab_glyph)
- Subpixel positioning
- Glyph hinting
- Kerning subtleties

These are pixel-level differences only — proportions, position,
size, colour, opacity, rotation, alignment, line spacing all
match. The visual jump from CSS overlay to Rust render is
imperceptible at typical viewing sizes.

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
