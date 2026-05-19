# Lumark — CSS preview ↔ Rust export WYSIWYG contract

Lumark renders watermarks twice: once as a live CSS overlay in the
editor (`src/components/editor/PreviewCanvas.tsx`), and once via
the Rust engine for the final exported image
(`src-tauri/src/engine/visible.rs`). The user must see exactly
what they will get. If the two render paths disagree about any
visible property, the preview is lying.

This file enumerates **every** visible degree of freedom and pins
the equivalent code on both sides. When you change one side, find
the row here, change the other, and update the row.

> A previous version of this project shipped multiple parity bugs
> because the contract was only documented for the symptoms that
> had been observed (size in B.3a, rotation in B.3b, weight in
> B.3c). Wrap, position-clamping, line-height, and per-line
> alignment all silently disagreed for months. This document is
> the systematic answer — every property gets a row.

## How to use this doc

1. Touching `PreviewCanvas.tsx` `watermarkStyle` or `positionToStyle` /
   `positionToTextAlign`? Open this doc, find the row, verify the
   Rust column still matches.
2. Touching `engine/visible.rs` `render` / `compute_position` /
   `draw_lines_onto` / `render_bold_text_buffer`? Same — find the
   row, verify the CSS column still matches.
3. Adding a new visible property? Add a row.
4. Each row should cite a test that proves parity. Tests live in
   `src-tauri/src/engine/visible.rs::tests`.

## The table

| Property | CSS preview | Rust engine | Parity test | Notes |
|---|---|---|---|---|
| font family | inherited from app body CSS (Inter Variable from `public/fonts/Inter-VariableFont_opsz,wght.ttf`) | `engine::fonts::Fonts::latin` (same file, embedded via `include_bytes!`) | `fonts::inter_loads` | Same file. CSS picks the weight axis via `font-weight: 700`; ab_glyph cannot, so the export uses synthetic bold OR optional `Inter-Bold.ttf` drop-in. Documented limitation. |
| font size | `fontSize: effectiveFontPx` where `effectiveFontPx = config.fontSize × displayShortEdge / REFERENCE_EDGE` | `scale_to_image(config.font_size, img_w, img_h) = config.font_size × min(img_w, img_h) / REFERENCE_EDGE` | `visible::scale_to_image_*` | `REFERENCE_EDGE = 1000` on both sides. Cross-stack convention: ImageMagick `%[fx:min(w,h)*N/100]`, Lightroom Proportional, Pillow `min(image.size)/divisor`. |
| font weight | `fontWeight: 700` | Inter-Bold.ttf if dropped into `resources/fonts/`, else synthetic bold via 2-pass +1px offset on a clean-alpha buffer | `visible::render_bold_buffer_preserves_user_opacity`, `fonts::bold_font_for_*` | ab_glyph cannot set the wght axis on a variable font. Synthetic bold is close, not pixel-identical; Inter-Bold drop-in closes the gap. |
| color | `color: config.color` (hex string) | `parse_hex_color(&config.color) → Rgba<u8>` | `visible::hex_color_long_form`, `hex_color_short_form` | Both accept `#RGB` and `#RRGGBB`. |
| opacity | `opacity: config.opacity / 100` | uniform alpha scaling of the rendered text buffer; `user_alpha = round(opacity / 100 × 255)` | `visible::render_bold_buffer_preserves_user_opacity` | Critical: alpha is applied **once** to a solid-alpha buffer, never via double-draws — otherwise overlapping strokes drift toward black. |
| rotation | `transform: rotate(Ndeg)` around the element's centre (CSS default `transform-origin: 50% 50%`) | `rotate_about_center` on a square rotation buffer composited at the upright text's centre | `visible::render_with_rotation_changes_pixel_footprint` | Identical pivot. The Rust buffer is `rotation_buffer_side(text_w, text_h)` so the diagonal fits. |
| position anchor (9-grid) | `positionToStyle` → `top/left/right/bottom + transform: translate(...)` per the 9 grid cells | `compute_position(...) -> (origin_x, origin_y)` per the same 9 grid cells | `visible::position_top_left` … `position_bottom_right` (9 tests) | Same formulas. CSS uses `translate(-50%, -50%)` for Center, Rust uses `(iw - tw) / 2`. |
| position overflow | no clamping — `translate(-50%, -50%)` lets overflowing text extend past both edges; `right/bottom: 0 + margin` lets overflow extend past the far edge | no `.max(0)` clamp on origin; rasterizer (`draw_text_mut` + `image::imageops::overlay`) clips out-of-bounds pixels | `visible::position_center_with_overflowing_width_returns_negative_x`, `position_bottom_right_with_overflowing_width_returns_negative_x` | Previously bugged: CSS centered overflow, Rust clamped to left edge. Fixed in commit after `2b5f76e`. |
| margin | CSS `margin: effectiveMarginPx` on the positioned element | `scale_to_image(config.margin, ...)` passed as `margin` to `compute_position` (only used by *Left and *Right; *Center ignores margin) | `visible::position_top_left` etc. | Margins are slider-unit pixels scaled the same way as font size. |
| text wrap | `whiteSpace: "pre"` — preserves user `\n` AND runs of spaces; **never** wraps at the container edge | `text.split('\n')` only — never wraps at word boundaries | `visible::position_center_with_overflowing_width_returns_negative_x` (overflow proof), the rendered text is single-line | Previously bugged: CSS had `pre-line` + `maxWidth` + `overflowWrap: break-word`, which silently word-wrapped long text. Fixed in `2b5f76e`. |
| per-line horizontal alignment | `textAlign: positionToTextAlign(position)` — left for *Left, center for *Center, right for *Right | `draw_lines_onto` — left-aligns each line to `origin_x` for *Left, centers each line within `text_w` for *Center, right-aligns each line to `origin_x + text_w` for *Right | `visible::draw_lines_per_line_alignment_matches_anchor_{left,center,right}` | Previously bugged: CSS used `textAlign: "center"` for all 9 positions, while Rust per-line-aligned to the anchor. Visible with multi-line text at *Left / *Right. Fixed alongside this doc. |
| line spacing | `lineHeight: 1` (line box = exactly font-size tall) | `line_height = scale.y` in `measure_block`; `draw_lines_onto` uses `line_y = origin_y + i × line_h` | `visible::measure_block_uses_unity_line_height` | Previously bugged: CSS used `1.2`, spacing multi-line text 20 % further apart than the export. A different multiplier is a valid design choice — change BOTH sides together. |
| text-shadow | none — explicitly removed | no shadow pass in the renderer | n/a | A semi-transparent black shadow at low foreground opacity drags the perceived colour toward black (`docs/watermark-engine-references.md` §3). Both sides intentionally have NO shadow. |
| letter spacing / kerning | CSS default (`letter-spacing: normal`, browser shaper applies font kern table) | ab_glyph natural advance with no kerning adjustments | not tested individually | Should match for ASCII Inter. CJK paths use Noto Sans TC the same way. Subtle drift possible at very small sizes; out of scope for v0.1. |
| OpenType features (variable axes, contextual alternates, stylistic sets) | browser default (no `font-feature-settings`, no `font-variation-settings` beyond `wght`) | ab_glyph applies no OT features and renders variable fonts at the file's default axis values | n/a (out of scope) | Inter Variable's `opsz` axis is ignored on both sides — the file's default opsz is used. Subtle glyph differences possible at extreme sizes. Documented limitation; revisiting requires a different shaper (e.g., `swash`). |

## Properties intentionally absent from the table

These exist in `PreviewCanvas.tsx` but have NO visual effect on the
exported image and so don't need a Rust counterpart:

- `pointerEvents: "none"`, `userSelect: "none"` — keep the preview
  non-interactive.
- `position: absolute` — DOM positioning for the overlay element.
- The wrapping `<div>` element's existence — it's a DOM concept.

## Open-source watermark tools surveyed

Lumark's render contract draws from three independent stacks. For
each property below, "tool default" is what most users see without
custom flags; "Lumark choice" is what we picked and why.

### Font size

- **ImageMagick** `convert -font ... -pointsize N` — N is in font
  points (= image px at 72 DPI). No proportional scaling unless
  you wrap it in `%[fx:min(w,h)*N/100]`.
- **Adobe Lightroom Watermark Editor** — "Proportional" size
  slider, anchored to a reference image dimension.
- **Pillow** `ImageFont.truetype(size=N)` — N in pixels of the
  image. Recipes often compute `N = min(image.size) / divisor`.
- **Lumark choice** — slider value × `min(w, h) / 1000`. The
  reference of `1000` is convenient ("px at one-megapixel-ish")
  and is documented at the top of `engine/visible.rs`.

### Multi-line text

- **ImageMagick** `annotate` — single line; `caption:` wraps to
  fit a `-size WxH` box.
- **Pillow** `draw.multiline_text(text, ..., spacing=N)` — `\n`
  splits lines; `spacing` is extra pixels between lines (default
  4).
- **watermark-image** (Rust crate) — single line only.
- **Lumark choice** — single line by default; user controls line
  breaks explicitly with `\n` (Enter in the textarea). Line
  spacing is exactly `font_size` (no extra leading). No
  auto-wrap. This matches the spirit of `Pillow.text` and
  Lightroom's text field — the user is in control of wrapping.
- **Why not auto-wrap** — would require parity word-wrap logic on
  both sides; ab_glyph has no built-in word breaker. Rather than
  approximate the browser's algorithm in Rust (and inevitably
  drift), we keep both sides simple and honest.

### Per-line alignment

- **ImageMagick** `annotate` — left-aligned by default; controlled
  by `-gravity` (which is the same 9-grid we use).
- **Pillow** `draw.multiline_text(..., align="left"|"center"|"right")`
  — explicit per-line alignment, independent of position.
- **CSS** — `text-align` controls per-line alignment, independent
  of the element's positioning.
- **Lumark choice** — per-line alignment is **tied to the chosen
  anchor**. *Left positions left-align each line, *Right positions
  right-align, *Center positions center each line within the
  block. Same principle as Lightroom's text-box anchor. This is
  more semantically meaningful than "always center" but means
  both render paths must implement the same per-line logic.

### Position anchor

- **ImageMagick** `-gravity NorthWest…SouthEast` — 9-grid.
- **Lightroom** anchor grid — 9-grid.
- **CSS** `top/left/right/bottom + transform` — equivalent to a
  9-grid with explicit margins.
- **Lumark choice** — 9-grid, exposed identically across all
  three layers (frontend type, CSS positioning, Rust enum).

## Catching future drift

The regression tests listed in the table above are the safety
net. CI runs `cargo test` so every commit verifies the Rust side.
The CSS side is human-readable — when you touch `watermarkStyle`,
**open this doc, scan the table, change anything that drifted**.

A future improvement (out of scope for v0.1) is a pixel-diff
integration test that renders the same input through both paths
and asserts bounded similarity. Headless `pnpm check:ui-overflow`
cannot do this today because it doesn't run Tauri's IPC / asset
protocol. A real diff harness would need a small Tauri test
runner, or it would have to extract the CSS render via headless
Chromium and the Rust render via `cargo test`, then compare them
in a separate step.
