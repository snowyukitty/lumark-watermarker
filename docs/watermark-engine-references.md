# Watermark Engine — References & Rationale

The user reported on 2026-05-18 that exported images looked completely
different from what the on-screen preview was showing. This document
captures what we learned from popular watermark tools, the specific
pattern they all converge on, and what Lumark changed in response.

The fix landed alongside this document; see commit message for
`Milestone B.3a — preview/export size parity + compact strip` for the
exact diff.

## The bug in one line

The slider value for **font size** and **margin** was being interpreted
as **absolute pixels** in both the CSS preview and the Rust export.
That sounds reasonable until you remember the preview is rendered on a
downscaled JPG and shown at viewport-dependent CSS pixels, while the
export runs on the full-resolution original. The same slider value
therefore produced wildly different text-to-image proportions in each
place. A user picking "39 px" on a preview displayed at ~600 px wide
saw text covering ~6.5 % of the image; the export on a 1254 × 1254
original applied the same 39 px literally, covering ~3 % of the image
— half the visible size. From the user's point of view: "the output
style is completely different".

## How real watermark tools solve this

Surveyed across three independent stacks:

### ImageMagick (C, since 1987)

ImageMagick's idiom for proportional watermark scaling is an FX
expression against the input image dimensions:

```sh
magick input.png \
  -set option:sz "%[fx:min(w,h)*30/100]" \
  \( watermark.png -resize "%[sz]" \) \
  -gravity SouthEast -composite output.png
```

The expression `min(w,h)*30/100` is **30 % of the image's shorter
edge**. Every watermark recipe on the ImageMagick discourse server
follows the same pattern. Gravity (`NorthWest`, `North`, `NorthEast`,
…) maps 1-to-1 onto our 9-grid `top-left … bottom-right`.

Sources:
- <https://imagemagick.org/discourse-server/viewtopic.php?t=34883>
- <https://im.snibgo.com/watermark.htm>

### Adobe Lightroom Classic — Watermark Editor

Lightroom exposes a **Proportional** size slider that is documented as
"relative to the size of the photo, so it automatically adjusts for
horizontal and vertical photos". Position is set via a 9-anchor grid
plus an **Inset** (LR Classic) or **Offset** (LR Cloud) slider — both
proportional to the image as well.

Source:
- <https://helpx.adobe.com/lightroom-classic/help/using-watermark-editor.html>

### Pillow / PIL recipes (Python)

The widely-shared recipe sets font size by `int(min(image.size) /
divisor)` where divisor controls the "size feel". Same trick: scale by
the image's shorter edge.

Sources:
- <https://www.geeksforgeeks.org/python/python-pillow-creating-a-watermark/>
- <https://www.thecodingcouple.com/watermark-images-python-pillow-pil/>

### Convergence

Three completely independent stacks — a 1987 C library, a flagship
commercial photo editor, and a community of Python recipes — landed on
the same model: **watermark dimensions are a percentage (or division)
of the image's shorter edge, not absolute pixels.**

Lumark v0.1 was the outlier. Fixed.

## What Lumark changed

`src-tauri/src/engine/visible.rs`:

```rust
/// Reference short-edge length the slider's font-size / margin values
/// are anchored to. Picking 1000 means: a font_size: 32 looks like
/// 32 px on a 1000 × N image, 64 px on a 2000 × N image, 16 px on a
/// 500 × N image — and matches what the user saw in the CSS preview.
pub const REFERENCE_EDGE: f32 = 1000.0;

fn scale_to_image(slider: u32, image_w: u32, image_h: u32) -> u32 {
    let short = image_w.min(image_h) as f32;
    let scaled = (slider as f32) * (short / REFERENCE_EDGE);
    scaled.round().max(1.0) as u32
}
```

`src/components/editor/PreviewCanvas.tsx` applies the same `slider ×
(display_short_edge / REFERENCE_EDGE)` against the displayed JPG's
client size (measured live via `ResizeObserver`). The reference edge
constant is kept in both files with an explicit cross-reference
comment so they cannot drift.

Same scaling now applies to:

- `font_size` slider (12–120 in slider units)
- `margin` slider (0–100 in slider units)
- The new text-shadow's blur and offset

Backwards compatibility: the slider data model is unchanged
(`number`), only the *interpretation* changes. Existing presets keep
their stored `fontSize` / `margin` values; they now produce the same
visual size on any input image. On a 1000-px short-edge image (roughly
the kind of source the preset authors had in mind) the rendered output
is identical to the old behaviour.

Slider unit labels in the inspector dropped the misleading `"px"`
suffix.

## What else we fixed in the same pass

**Drop shadow.** The CSS preview always had a `text-shadow:
0 1px 4px rgba(0,0,0,0.3)`. The Rust render had nothing. Exports
against busy or pale backgrounds were essentially invisible. The
renderer now draws each line twice — once as a semi-transparent black
shadow offset by `effective_font / 32` pixels, then the foreground —
which approximates the CSS look without introducing a new dependency.

**Compact thumbnail strip.** The 4:3 `object-cover` card layout made
each loaded image fill the strip and clipped the long edges, which
the user reported (twice) as "the thumbnail is too big and doesn't
show fully". Replaced with a row layout: 48 × 48 `object-contain`
thumb plus filename (truncate + `title` tooltip) plus dimensions —
about 8 images fit on a 600-px-tall scroll area instead of 3, and the
whole image is visible.

## What we deliberately did **not** change

- **The font.** ab_glyph cannot vary Inter's weight axis at render
  time, so the export still uses the regular weight while the CSS
  preview uses `font-weight: 700`. Visually different but not
  catastrophic. Bundling Inter Bold as a separate file would close
  this gap; deferred.
- **Export rotation.** Still preview-only, still honestly documented.
  A real implementation needs a transparent buffer composite around
  `imageproc::geometric_transformations::rotate_about_center`; out of
  scope for B.3a.
- **Image / logo watermark.** Roadmap item C1.
- **Tile / repeat mode.** Roadmap item C2.

## Lessons for future watermark work

1. **Slider units should describe what the *export* will produce, not
   what CSS will render.** If the slider says "px" and the export
   uses different "px", the user has been lied to.
2. **Anchor relative sizes to the image's shorter edge.** Width-only
   scaling breaks for portrait images; height-only breaks for
   landscape. ImageMagick's `min(w,h)` is canonical.
3. **Reference dimension matters less than consistency.** 1000 is
   convenient (mental model: "px at one-megapixel-ish"); 100, 800, or
   the preview JPG's edge would all work as long as both code paths
   agree.
4. **Live `ResizeObserver`** is the cheapest way to get the displayed
   image size from React. Cheaper than computing it from natural-dim
   ratios + parent layout math, and immune to viewport changes.
5. **Text shadow doubles the rendering cost.** For batch processing
   that matters at scale; the current single-pass approach is fine
   for the dozens-of-images use case.

## Related docs

- `docs/handoff-to-codex.md` — engineering handoff log.
- `docs/ux-review-and-roadmap.md` — broader UX roadmap; B.3 items
  beyond this fix are still pending.
- `docs/v0.1-preview-alpha-freeze.md` — state-of-project snapshot.
  This fix is a small bug-fix on top of the freeze tag, on the same
  branch. The `v0.1-preview-alpha` tag stays at `df8a502`.

## B.3c — the underlying weight mismatch

After B.3a (size parity) and B.3b (rotation + colour shadow), the
user tested again and reported the export still looked different
from the preview: same colour, same position, similar rotation,
but visibly **thinner / lighter**. They flagged that "there may be
a very important underlying reason".

There was, and it took three attempts to find it.

### Root cause

The CSS preview overlay sets `font-weight: 700`. The browser reads
the Inter Variable font, interpolates its `wght` variation axis to
position 700, and renders Inter Bold outlines.

The Rust export engine loads the same Inter Variable file through
`ab_glyph`, but `ab_glyph` has **no API to set variation axis
coordinates** — confirmed against the `Font` trait docs
(<https://docs.rs/ab_glyph/latest/ab_glyph/trait.Font.html>). A
variable font in ab_glyph renders at the file's *default* axis
values. For Inter Variable, the default `wght` is 400 — Inter
Regular.

So:

- Preview: Inter Bold outlines.
- Export: Inter Regular outlines.

Same font file, different glyphs. Stroke widths differ by ~50 %.
That's the gap the user kept seeing. No amount of size or shadow
adjustment was going to fix it because the issue was the glyph
outlines themselves.

### The fix in B.3c — synthetic bold via clean-alpha buffer

Two parts that work together:

1. **Synthetic bold.** Each line is drawn twice into a temporary
   buffer — once at `(x, 0)` and once at `(x + 1, 0)`. The +1-px
   horizontal offset thickens every vertical stroke by one pixel.
   Inter Bold has roughly one extra pixel of stroke weight at
   typical export sizes, so the visual match is close.

2. **Clean alpha via buffer approach.** Drawing the same glyph
   twice on the canvas at the user's opacity would create alpha
   pileup in overlap regions — the exact bug from B.3a's shadow
   pass. Instead, the renderer:

   - Allocates a transparent RGBA buffer the size of the text
     bounding box plus 1 px for the bold offset.
   - Draws both passes into the buffer with the user's colour at
     **full alpha 255**. Where strokes overlap, alpha caps at 255
     (no pileup).
   - Multiplies every non-zero alpha by `user_alpha / 255` so the
     entire buffer carries exactly the user's chosen opacity, no
     more, no less.
   - Composites the buffer onto the canvas, or rotates it first
     when `rotation != 0` and then composites at the upright
     text's centre.

   A new unit test
   (`render_bold_buffer_preserves_user_opacity`) verifies the
   buffer's max alpha equals exactly `user_alpha` and never
   exceeds it.

The buffer-based render also unified the rotation and non-rotation
paths — both now go through the same `render_bold_text_buffer()`
helper.

### Honest limitation that remains

Synthetic bold is *not* pixel-identical to Inter Bold. Real bold
glyphs have different proportions, slightly wider letterforms, and
distinct curves on letters like `a` `g` `e`. The +1-px offset only
thickens existing strokes, so the export reads "bolder than
regular" but the letterforms are still Inter Regular's. For a
true pixel-match the project needs to **bundle a static
`Inter-Bold.ttf`** alongside the variable font and have the engine
load the bold file when rendering bold text. That's the cleanest
fix and is on the roadmap.

### Process lesson — round two

This took three iterations (B.3a, B.3b, B.3c) because I kept
adjusting *consequences* of the weight gap — size scaling, shadow
behaviour, rotation — without ever investigating the **glyph
shapes themselves**. The user repeatedly said "the output looks
different" and I kept assuming size or colour or rotation. The
question I should have asked on iteration one was: *are the
preview and export rendering the same glyph outlines?* They
weren't. Looking at `ab_glyph`'s Font trait for an axis-setting
method (and finding none) takes about ten minutes; doing it on
attempt one would have saved three round-trips.

The general lesson is: when a visual gap persists across multiple
fix attempts, stop adjusting the *adjacent* knobs and check the
foundation. Different glyph outlines is a foundation problem; size
is a knob.
