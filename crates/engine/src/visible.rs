//! Visible text watermark renderer.
//!
//! Pure image manipulation. The renderer takes a `DynamicImage`, a
//! `VisibleConfig`, and a font, and returns a new RGBA image with the
//! watermark drawn on top. No filesystem, no Tauri, no IPC.
//!
//! ## Preview/export contract
//!
//! Since B.8, this renderer is the single source of truth for BOTH the
//! editor preview and the export path:
//!
//! - native Tauri commands call this function for full-resolution export.
//! - the webview compiles this crate to WASM and calls this function from
//!   `PreviewCanvas.tsx` for live Canvas2D preview.
//!
//! There is no CSS watermark overlay and no second renderer to keep in
//! sync. The rules below define the output of this renderer so both
//! targets stay predictable:
//!
//! 1. `font_size` and `margin` are *not* absolute pixels — they are
//!    interpreted as "px at a 1000-px-short-edge reference image" and
//!    scaled by `scale_to_image()` against the render buffer's shorter
//!    edge. The WASM preview renders a clamped lower-resolution buffer;
//!    export renders the original full-resolution source. Same config,
//!    same proportional result.
//!    Cross-stack evidence: ImageMagick's `%[fx:min(w,h)*N/100]`,
//!    Lightroom's "Proportional" size slider, every PIL watermark recipe.
//!
//! 2. `rotation` draws text into a transparent buffer sized to the
//!    upright text's diagonal, rotates the buffer around its center, and
//!    composites it so the buffer's center lands at the upright text's
//!    center. This preserves the expected "rotated around the text's own
//!    centre, overflowing its position cell" behaviour.
//!
//! 3. **No drop shadow.** A previous version layered a semi-transparent
//!    black shadow under the foreground for visual richness. At low
//!    opacity (≤ 30 %) the shadow alpha ends up larger than the
//!    foreground alpha *relative to the chosen colour*, dragging the
//!    visible result toward black. The user reported "exported colour
//!    is wrong" — the shadow was the cause. The fix is to render the
//!    text exactly once, with exactly the colour and opacity the user
//!    asked for.
//!
//! 4. **No word wrap.** Text is split only at literal `\n`. Long
//!    single-line text that exceeds the image width is rendered as
//!    one overflowing line. If the user wants the text to break, they
//!    type `\n` (Enter) at the break point. The contract is honest: you
//!    see what you get, including overflow.
//!
//! 5. **No position clamping for overflow.** `compute_position`
//!    returns the raw origin even when the text is wider or taller
//!    than the image. For centered positions this means the text
//!    extends past both image edges equally. A previous version did
//!    `(x.max(0), y.max(0))` which silently shifted overflowing
//!    centered text to the left edge, lying to the user about where
//!    their watermark would actually sit. The rasterizer
//!    (`draw_text_mut` + `overlay`) clips out-of-bounds pixels cleanly,
//!    so negative origins are safe to pass through.
//!
//! 6. **Line spacing = font height (1.0 multiplier).** Each
//!    successive line is drawn `scale.y` pixels below the previous
//!    line's top edge. A previous CSS-overlay preview used `1.2`, so
//!    multi-line text was spaced 20 % further apart in preview than in
//!    export. If the multiplier is revisited as a design choice, this
//!    renderer is the single place to change it.
//!
//! 7. **Per-line horizontal alignment matches the chosen anchor.**
//!    `draw_lines_onto` aligns each line within the text block:
//!    *Left positions left-align each line to `origin_x`, *Right
//!    positions right-align each line to `origin_x + text_w`, and
//!    *Center positions center each line within `text_w`. A previous
//!    CSS-overlay preview used `text-align: center` uniformly, breaking
//!    parity for multi-line text with varying line widths at *Left /
//!    *Right anchors.

use ab_glyph::{FontVec, PxScale};
use image::imageops::overlay;
use image::{DynamicImage, Rgba, RgbaImage};
use imageproc::drawing::{draw_text_mut, text_size};
use imageproc::geometric_transformations::{rotate_about_center, Interpolation};
use serde::{Deserialize, Serialize};

/// The reference short-edge length the slider's font-size / margin values
/// are anchored to. The WASM preview calls this same function, so no
/// frontend duplicate of this constant is needed.
pub const REFERENCE_EDGE: f32 = 1000.0;

pub fn scale_to_image(slider: u32, image_w: u32, image_h: u32) -> u32 {
    let short = image_w.min(image_h) as f32;
    let scaled = (slider as f32) * (short / REFERENCE_EDGE);
    scaled.round().max(1.0) as u32
}

/// Nine-grid placement OR a free Custom anchor.
///
/// Custom { x, y } encodes fractional coordinates in [0,1] where
/// the text block's CENTER lands. Drag-to-position in the preview
/// emits this variant. Margin is ignored for Custom anchors — the
/// user has already chosen the exact spot.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum WatermarkPosition {
    TopLeft,
    TopCenter,
    TopRight,
    CenterLeft,
    Center,
    CenterRight,
    BottomLeft,
    BottomCenter,
    BottomRight,
    Custom { x: f32, y: f32 },
}

fn default_stroke_color() -> String {
    "#000000".to_string()
}
fn default_stroke_opacity() -> u32 {
    100
}

/// Tile/repeat watermark across the entire image — the strongest
/// anti-screenshot pattern. When enabled, position and margin are
/// ignored; the text is stamped in a regular grid at the configured
/// spacing, with each stamp rotated by `rotation`.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TileConfig {
    pub enabled: bool,
    /// Distance between tile centres at REFERENCE_EDGE=1000. Scaled
    /// the same way fontSize and margin are.
    pub spacing: u32,
}

impl Default for TileConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            spacing: 200,
        }
    }
}

/// Frontend `VisibleWatermarkConfig` mirror.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VisibleConfig {
    pub visible_mark_text: String,
    pub font_size: u32,
    pub color: String,
    pub opacity: u32,
    /// Degrees, applied around the text block's centre. 0 = upright.
    pub rotation: f32,
    pub position: WatermarkPosition,
    pub margin: u32,
    /// Outline width at REFERENCE_EDGE=1000. 0 = no stroke. Scaled
    /// the same way fontSize and margin are. Defaults to 0 so
    /// configs persisted before this field was added still
    /// deserialize cleanly.
    #[serde(default)]
    pub stroke_width: u32,
    #[serde(default = "default_stroke_color")]
    pub stroke_color: String,
    #[serde(default = "default_stroke_opacity")]
    pub stroke_opacity: u32,
    /// Tile/repeat mode. When enabled, the text is stamped in a
    /// regular grid across the entire image. Position and margin
    /// are ignored.
    #[serde(default)]
    pub tile: TileConfig,
}

impl Default for VisibleConfig {
    fn default() -> Self {
        Self {
            visible_mark_text: String::new(),
            font_size: 32,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            stroke_width: 0,
            stroke_color: default_stroke_color(),
            stroke_opacity: default_stroke_opacity(),
            tile: TileConfig::default(),
        }
    }
}

pub fn parse_hex_color(s: &str) -> Rgba<u8> {
    let s = s.trim_start_matches('#');
    let bytes = match s.len() {
        3 => {
            let r = u8::from_str_radix(&s[0..1].repeat(2), 16).unwrap_or(0);
            let g = u8::from_str_radix(&s[1..2].repeat(2), 16).unwrap_or(0);
            let b = u8::from_str_radix(&s[2..3].repeat(2), 16).unwrap_or(0);
            [r, g, b]
        }
        6 => {
            let r = u8::from_str_radix(&s[0..2], 16).unwrap_or(0);
            let g = u8::from_str_radix(&s[2..4], 16).unwrap_or(0);
            let b = u8::from_str_radix(&s[4..6], 16).unwrap_or(0);
            [r, g, b]
        }
        _ => [0, 0, 0],
    };
    Rgba([bytes[0], bytes[1], bytes[2], 255])
}

pub fn compute_position(
    image_w: u32,
    image_h: u32,
    text_w: u32,
    text_h: u32,
    position: WatermarkPosition,
    margin: u32,
) -> (i32, i32) {
    let iw = image_w as i32;
    let ih = image_h as i32;
    let tw = text_w as i32;
    let th = text_h as i32;
    let m = margin as i32;

    use WatermarkPosition::*;

    // Custom anchor: (x, y) fractions in [0,1] specify the text
    // BLOCK CENTER. Margin is intentionally ignored — the user
    // dragged the watermark to exactly this point. Fractions
    // outside [0,1] are honoured (drag past the image edge ⇒ the
    // watermark really goes off-canvas; consistent with the
    // grid-anchor overflow contract).
    if let Custom { x, y } = position {
        let anchor_x = (x * image_w as f32).round() as i32;
        let anchor_y = (y * image_h as f32).round() as i32;
        return (anchor_x - tw / 2, anchor_y - th / 2);
    }

    let x = match position {
        TopLeft | CenterLeft | BottomLeft => m,
        TopCenter | Center | BottomCenter => (iw - tw) / 2,
        TopRight | CenterRight | BottomRight => iw - tw - m,
        Custom { .. } => unreachable!("handled above"),
    };
    let y = match position {
        TopLeft | TopCenter | TopRight => m,
        CenterLeft | Center | CenterRight => (ih - th) / 2,
        BottomLeft | BottomCenter | BottomRight => ih - th - m,
        Custom { .. } => unreachable!("handled above"),
    };

    // No `.max(0)` clamp here. When the text is wider or taller than
    // the image, the raw origin is what CSS's translate(-50%, -50%)
    // and right/bottom anchoring produce — overflow extends past the
    // image edges symmetrically for centered positions and past the
    // far edge for *right / *bottom positions. Clamping to (0,0)
    // would silently re-anchor overflowing centered text to the
    // top-left corner, which is the WYSIWYG violation we explicitly
    // refuse. `draw_text_mut` and `overlay()` both clip out-of-bounds
    // pixels safely, so negative origins are not a crash risk.
    (x, y)
}

fn measure_block(font: &FontVec, scale: PxScale, text: &str) -> (u32, u32, u32) {
    let line_height = scale.y as u32;
    if text.is_empty() {
        return (0, 0, line_height);
    }
    let mut max_w: u32 = 0;
    let mut lines: u32 = 0;
    for line in text.split('\n') {
        let (w, _h) = text_size(scale, font, line);
        if w > max_w {
            max_w = w;
        }
        lines += 1;
    }
    let total_h = lines.saturating_mul(line_height);
    (max_w, total_h, line_height)
}

fn rotation_buffer_side(text_w: u32, text_h: u32) -> u32 {
    let diag = ((text_w as f32).hypot(text_h as f32)).ceil() as u32;
    diag.saturating_add(4)
}

/// Compute the bounding box of the watermark without rendering pixels.
/// Returns `(x, y, width, height)` in image coordinates. For tile mode,
/// returns `None` since there's no single meaningful bbox.
pub fn compute_watermark_bbox(
    image_w: u32,
    image_h: u32,
    config: &VisibleConfig,
    font: &FontVec,
    bold_font: Option<&FontVec>,
) -> Option<(i32, i32, u32, u32)> {
    if config.tile.enabled {
        return None;
    }
    if config.visible_mark_text.trim().is_empty() {
        return None;
    }

    let effective_font = scale_to_image(config.font_size, image_w, image_h);
    let effective_margin = scale_to_image(config.margin, image_w, image_h);
    let scale = PxScale {
        x: effective_font as f32,
        y: effective_font as f32,
    };

    let measure_font = bold_font.unwrap_or(font);
    let (text_w, text_h, _line_h) = measure_block(measure_font, scale, &config.visible_mark_text);

    let (origin_x, origin_y) = compute_position(
        image_w,
        image_h,
        text_w,
        text_h,
        config.position,
        effective_margin,
    );

    let stroke_eff = if config.stroke_width > 0 {
        scale_to_image(config.stroke_width, image_w, image_h).min(64) as i32
    } else {
        0
    };

    if config.rotation.abs() > 0.05 {
        let buf_w = text_w + 2 + (stroke_eff as u32 * 2);
        let buf_h = text_h + (text_h / 5).max(4) + (stroke_eff as u32 * 2);
        let rot_side = rotation_buffer_side(buf_w, buf_h);
        let text_centre_x = origin_x + text_w as i32 / 2;
        let text_centre_y = origin_y + text_h as i32 / 2;
        let bx = text_centre_x - rot_side as i32 / 2;
        let by = text_centre_y - rot_side as i32 / 2;
        Some((bx, by, rot_side, rot_side))
    } else {
        let bx = origin_x - stroke_eff;
        let by = origin_y - stroke_eff;
        let bw = text_w + 2 + (stroke_eff as u32 * 2);
        let bh = text_h + (text_h / 5).max(4) + (stroke_eff as u32 * 2);
        Some((bx, by, bw, bh))
    }
}

pub fn render(
    source: &DynamicImage,
    config: &VisibleConfig,
    font: &FontVec,
    bold_font: Option<&FontVec>,
) -> Result<RgbaImage, String> {
    let mut canvas: RgbaImage = source.to_rgba8();

    if config.visible_mark_text.trim().is_empty() {
        return Ok(canvas);
    }

    let (img_w, img_h) = (canvas.width(), canvas.height());

    let effective_font = scale_to_image(config.font_size, img_w, img_h);
    let effective_margin = scale_to_image(config.margin, img_w, img_h);

    let scale = PxScale {
        x: effective_font as f32,
        y: effective_font as f32,
    };

    // If a real bold font was passed in, measure with it so the buffer
    // matches the actual rendered glyph metrics. Otherwise measure with
    // the regular (and we'll synthesize bold below).
    let measure_font: &FontVec = bold_font.unwrap_or(font);
    let (text_w, text_h, line_h) = measure_block(measure_font, scale, &config.visible_mark_text);

    let (origin_x, origin_y) = compute_position(
        img_w,
        img_h,
        text_w,
        text_h,
        config.position,
        effective_margin,
    );

    let color = parse_hex_color(&config.color);
    let opacity_clamped = config.opacity.min(100);
    let user_alpha = ((opacity_clamped as f32 / 100.0) * 255.0).round() as u8;

    // Stroke: scale-to-image and clamp to a reasonable cap so a
    // misconfigured stroke can't quadratically blow up render
    // time. 12 px at the reference 1000-px edge is already a very
    // thick outline; the inspector slider tops out at 8.
    let stroke_eff = if config.stroke_width > 0 {
        scale_to_image(config.stroke_width, img_w, img_h).min(64)
    } else {
        0
    };
    let stroke_alpha = if stroke_eff > 0 {
        let s = config.stroke_opacity.min(100);
        ((s as f32 / 100.0) * 255.0).round() as u8
    } else {
        0
    };

    // Build a transparent text buffer with SOLID-ALPHA colour so the
    // optional synthetic-bold double-draw saturates to 255 in overlap
    // regions (no alpha pileup). Apply the user's opacity uniformly
    // after.
    //
    // Path A: `bold_font` is `Some(...)` — the user has dropped a real
    // Inter-Bold.ttf into resources/fonts/. Draw the text **once**
    // with that font, single pass, true bold glyph outlines. Pixel-
    // accurate native export when the optional font is present.
    //
    // Path B: `bold_font` is `None` — ab_glyph cannot set the wght
    // axis on Inter Variable, so the only way to approximate bold is
    // to draw each glyph twice shifted by +1 px horizontally. Strokes
    // thicken by ~1 px — close to Inter Bold's ~1.5× stroke weight
    // but the underlying *letterforms* are still Inter Regular's.
    // Documented honestly in docs/watermark-engine-references.md.
    let fill_buf = render_bold_text_buffer(
        font,
        bold_font,
        scale,
        Rgba([color.0[0], color.0[1], color.0[2], 255]),
        user_alpha,
        &config.visible_mark_text,
        line_h,
        text_w,
        text_h,
        config.position,
    );

    // If stroke is enabled, build an outline layer the same size as
    // fill_buf + 2*stroke_eff padding on each side. The fill is then
    // composited at (stroke_eff, stroke_eff) inside the layer so the
    // stroke surrounds the glyph shapes evenly. Result is a single
    // composite buffer that the existing rotation/blit path treats
    // exactly like the old fill-only buffer (just bigger).
    let (text_buf, content_offset_x, content_offset_y) =
        if stroke_eff > 0 && stroke_alpha > 0 {
            let s = stroke_eff as i32;
            let stroke_color = parse_hex_color(&config.stroke_color);
            let comp_w = (fill_buf.width() as i32 + 2 * s) as u32;
            let comp_h = (fill_buf.height() as i32 + 2 * s) as u32;
            let mut stroke_layer =
                RgbaImage::from_pixel(comp_w, comp_h, Rgba([0, 0, 0, 0]));

            // Draw the text at every offset in the [-s, +s] square
            // ring (excluding the centre, which the fill covers). The
            // square outline is cheaper than a true round outline and
            // visually indistinguishable at typical sizes (1-8 px).
            // Stroke uses single-pass (no synthetic bold) so the
            // outline stays crisp; the fill on top still uses
            // synthetic/real bold as the user configured.
            let stroke_draw_font = bold_font.unwrap_or(font);
            for dy in -s..=s {
                for dx in -s..=s {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    draw_lines_onto(
                        &mut stroke_layer,
                        stroke_draw_font,
                        scale,
                        Rgba([
                            stroke_color.0[0],
                            stroke_color.0[1],
                            stroke_color.0[2],
                            255,
                        ]),
                        &config.visible_mark_text,
                        line_h,
                        s + dx,
                        s + dy,
                        text_w,
                        config.position,
                    );
                }
            }
            if stroke_alpha < 255 {
                for px in stroke_layer.pixels_mut() {
                    if px.0[3] > 0 {
                        let scaled = (px.0[3] as u32 * stroke_alpha as u32) / 255;
                        px.0[3] = scaled as u8;
                    }
                }
            }
            overlay(&mut stroke_layer, &fill_buf, s as i64, s as i64);
            (stroke_layer, s, s)
        } else {
            (fill_buf, 0, 0)
        };

    // Build the final stamp (with optional rotation applied).
    let stamp = if config.rotation.abs() > 0.05 {
        let rot_side = rotation_buffer_side(text_buf.width(), text_buf.height());
        let mut rot_buf = RgbaImage::from_pixel(rot_side, rot_side, Rgba([0, 0, 0, 0]));
        let dst_x = ((rot_side as i32 - text_buf.width() as i32) / 2) as i64;
        let dst_y = ((rot_side as i32 - text_buf.height() as i32) / 2) as i64;
        overlay(&mut rot_buf, &text_buf, dst_x, dst_y);
        let radians = config.rotation.to_radians();
        rotate_about_center(
            &rot_buf,
            radians,
            Interpolation::Bilinear,
            Rgba([0, 0, 0, 0]),
        )
    } else {
        text_buf
    };

    if config.tile.enabled {
        // Tile mode: repeat the stamp across the entire canvas.
        let spacing = scale_to_image(config.tile.spacing, img_w, img_h).max(stamp.width().max(stamp.height()));
        let sw = stamp.width() as i32;
        let sh = stamp.height() as i32;
        let sp = spacing as i32;

        // Centre the grid on the image so the pattern looks balanced.
        let cx = img_w as i32 / 2;
        let cy = img_h as i32 / 2;
        let start_x = cx - ((cx / sp) + 1) * sp;
        let start_y = cy - ((cy / sp) + 1) * sp;

        let mut gx = start_x;
        while gx < img_w as i32 + sw {
            let mut gy = start_y;
            while gy < img_h as i32 + sh {
                let blit_x = (gx - sw / 2) as i64;
                let blit_y = (gy - sh / 2) as i64;
                overlay(&mut canvas, &stamp, blit_x, blit_y);
                gy += sp;
            }
            gx += sp;
        }
    } else {
        // Single placement.
        if config.rotation.abs() > 0.05 {
            let text_centre_x = origin_x + text_w as i32 / 2;
            let text_centre_y = origin_y + text_h as i32 / 2;
            let comp_x = (text_centre_x - stamp.width() as i32 / 2) as i64;
            let comp_y = (text_centre_y - stamp.height() as i32 / 2) as i64;
            overlay(&mut canvas, &stamp, comp_x, comp_y);
        } else {
            overlay(
                &mut canvas,
                &stamp,
                (origin_x - content_offset_x) as i64,
                (origin_y - content_offset_y) as i64,
            );
        }
    }

    Ok(canvas)
}

/// Build a transparent RGBA buffer containing the watermark text drawn
/// with synthetic-bold weight at exactly `user_alpha` opacity.
///
/// The buffer's width is `text_w + 2` so the +1-px offset bold pass has
/// somewhere to land without clipping at the right edge.
fn render_bold_text_buffer(
    font: &FontVec,
    bold_font: Option<&FontVec>,
    scale: PxScale,
    color_solid: Rgba<u8>,
    user_alpha: u8,
    text: &str,
    line_h: u32,
    text_w: u32,
    text_h: u32,
    position: WatermarkPosition,
) -> RgbaImage {
    // Buffer is intentionally a little bigger than the measured text:
    // +2 px wide for the +1-px synthetic-bold offset, +20 % tall so
    // glyph descenders (g, y, p, etc.) don't get clipped at the
    // bottom edge when `line_h` approximates `scale.y`.
    let buf_w = text_w + 2;
    let buf_h = text_h + (text_h / 5).max(4);
    let mut buf = RgbaImage::from_pixel(buf_w, buf_h, Rgba([0, 0, 0, 0]));

    match bold_font {
        Some(bold) => {
            // Real bold available — single pass, true bold outlines.
            // Real bold outlines for native export when available.
            draw_lines_onto(
                &mut buf,
                bold,
                scale,
                color_solid,
                text,
                line_h,
                0,
                0,
                text_w,
                position,
            );
        }
        None => {
            // Fallback: synthetic bold via 2-pass horizontal offset.
            // The buffer's solid alpha means overlap saturates at 255
            // — no compound-alpha colour drift.
            draw_lines_onto(
                &mut buf,
                font,
                scale,
                color_solid,
                text,
                line_h,
                0,
                0,
                text_w,
                position,
            );
            draw_lines_onto(
                &mut buf,
                font,
                scale,
                color_solid,
                text,
                line_h,
                1,
                0,
                text_w,
                position,
            );
        }
    }

    // Apply the user's opacity uniformly. The buffer now carries
    // exactly the alpha the user asked for, on every pixel — no
    // pileup, no colour drift.
    if user_alpha < 255 {
        for px in buf.pixels_mut() {
            if px.0[3] > 0 {
                let scaled = (px.0[3] as u32 * user_alpha as u32) / 255;
                px.0[3] = scaled as u8;
            }
        }
    }

    buf
}

fn draw_lines_onto(
    canvas: &mut RgbaImage,
    font: &FontVec,
    scale: PxScale,
    rgba: Rgba<u8>,
    text: &str,
    line_h: u32,
    origin_x: i32,
    origin_y: i32,
    text_w: u32,
    position: WatermarkPosition,
) {
    for (i, line) in text.split('\n').enumerate() {
        if line.is_empty() {
            continue;
        }
        let line_y = origin_y + (i as i32) * (line_h as i32);
        let (this_line_w, _h) = text_size(scale, font, line);
        // Custom positions center each line within the block, same
        // as the grid Center anchors — the watermark visually sits
        // around its anchor point and short lines look balanced.
        let line_x = match position {
            WatermarkPosition::TopCenter
            | WatermarkPosition::Center
            | WatermarkPosition::BottomCenter
            | WatermarkPosition::Custom { .. } => {
                origin_x + ((text_w as i32 - this_line_w as i32) / 2)
            }
            WatermarkPosition::TopRight
            | WatermarkPosition::CenterRight
            | WatermarkPosition::BottomRight => origin_x + (text_w as i32 - this_line_w as i32),
            _ => origin_x,
        };
        draw_text_mut(canvas, rgba, line_x, line_y, scale, font, line);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hex_color_long_form() {
        let c = parse_hex_color("#ff4444");
        assert_eq!(c.0, [0xff, 0x44, 0x44, 255]);
    }

    #[test]
    fn hex_color_short_form() {
        let c = parse_hex_color("#f44");
        assert_eq!(c.0, [0xff, 0x44, 0x44, 255]);
    }

    #[test]
    fn hex_color_without_hash() {
        let c = parse_hex_color("000000");
        assert_eq!(c.0, [0, 0, 0, 255]);
    }

    #[test]
    fn position_top_left() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::TopLeft, 20);
        assert_eq!((x, y), (20, 20));
    }

    #[test]
    fn position_top_center() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::TopCenter, 20);
        assert_eq!((x, y), (450, 20));
    }

    #[test]
    fn position_top_right() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::TopRight, 20);
        assert_eq!((x, y), (880, 20));
    }

    #[test]
    fn position_center_left() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::CenterLeft, 20);
        assert_eq!((x, y), (20, 375));
    }

    #[test]
    fn position_center() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::Center, 20);
        assert_eq!((x, y), (450, 375));
    }

    #[test]
    fn position_center_right() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::CenterRight, 20);
        assert_eq!((x, y), (880, 375));
    }

    #[test]
    fn position_bottom_left() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::BottomLeft, 20);
        assert_eq!((x, y), (20, 730));
    }

    #[test]
    fn position_bottom_center() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::BottomCenter, 20);
        assert_eq!((x, y), (450, 730));
    }

    #[test]
    fn position_bottom_right() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::BottomRight, 20);
        assert_eq!((x, y), (880, 730));
    }

    #[test]
    fn position_top_left_with_overflowing_width_still_starts_at_margin() {
        // TopLeft uses margin directly for x. Overflow width doesn't
        // change that — the text still starts at (margin, margin)
        // and just extends past the right edge.
        let (x, y) = compute_position(100, 100, 200, 50, WatermarkPosition::TopLeft, 10);
        assert_eq!((x, y), (10, 10));
    }

    #[test]
    fn position_center_with_overflowing_width_returns_negative_x() {
        // CSS parity: when text is wider than the image and position
        // is Center, `transform: translate(-50%, -50%)` puts the text
        // div centered on the image — its left edge extends past the
        // image's left edge by (text_w - image_w) / 2. The renderer
        // MUST return that negative x so the export matches what the
        // preview shows. The previous `.max(0)` clamp silently shifted
        // the text to (0, y_centered), breaking WYSIWYG for any
        // user with text wider than their image.
        let (x, y) = compute_position(100, 100, 200, 50, WatermarkPosition::Center, 10);
        assert_eq!(x, -50);
        assert_eq!(y, 25); // (100 - 50) / 2
    }

    #[test]
    fn measure_block_uses_unity_line_height() {
        // Contract rule 6: line spacing = font height (1.0
        // multiplier). If anyone bumps this to a typographic 1.2,
        // both WASM preview and native export will change because
        // they call this same renderer.
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let scale = PxScale { x: 40.0, y: 40.0 };
        let (_w, total_h, line_h) = measure_block(&font, scale, "A\nB\nC");
        assert_eq!(
            line_h, 40,
            "line_height must equal scale.y, not 1.2x scale.y"
        );
        assert_eq!(
            total_h, 120,
            "3 lines × 40px each = 120 px (no extra leading)"
        );
    }

    #[test]
    fn draw_lines_per_line_alignment_matches_anchor_center() {
        // Contract rule 7: for *Center positions, each line is
        // centered within the block's `text_w` (the widest line's
        // width). We verify by rendering two lines of different
        // widths and checking that the shorter line's drawn pixels
        // start *to the right of* the longer line's left edge.
        use crate::fonts::Fonts;
        let fonts = Fonts::load().unwrap();
        let scale = PxScale { x: 40.0, y: 40.0 };
        let mut canvas = RgbaImage::from_pixel(400, 200, Rgba([255, 255, 255, 255]));
        // Two lines: "WIDE LINE" (long) and "SHORT" (short).
        let text = "WIDE LINE\nSHORT";
        let (text_w, _h, line_h) = measure_block(&fonts.latin, scale, text);
        draw_lines_onto(
            &mut canvas,
            &fonts.latin,
            scale,
            Rgba([0, 0, 0, 255]),
            text,
            line_h,
            0,
            0,
            text_w,
            WatermarkPosition::Center,
        );
        // Find the leftmost dark pixel on line 1 (y in [0, 40)).
        let leftmost_line1 = leftmost_dark_x(&canvas, 0..40);
        // Find the leftmost dark pixel on line 2 (y in [40, 80)).
        let leftmost_line2 = leftmost_dark_x(&canvas, 40..80);
        assert!(
            leftmost_line2 > leftmost_line1,
            "Center anchor must center short lines: line2 leftmost {leftmost_line2} \
             should be > line1 leftmost {leftmost_line1}"
        );
    }

    #[test]
    fn draw_lines_per_line_alignment_matches_anchor_right() {
        // Contract rule 7: for *Right positions, each line is
        // right-aligned to (origin_x + text_w). Short lines should
        // have their RIGHT edges flush with the long line's right
        // edge — i.e., short line is drawn further right than
        // origin_x + 0.
        use crate::fonts::Fonts;
        let fonts = Fonts::load().unwrap();
        let scale = PxScale { x: 40.0, y: 40.0 };
        let mut canvas = RgbaImage::from_pixel(400, 200, Rgba([255, 255, 255, 255]));
        let text = "WIDE LINE\nSHORT";
        let (text_w, _h, line_h) = measure_block(&fonts.latin, scale, text);
        draw_lines_onto(
            &mut canvas,
            &fonts.latin,
            scale,
            Rgba([0, 0, 0, 255]),
            text,
            line_h,
            0,
            0,
            text_w,
            WatermarkPosition::BottomRight,
        );
        let leftmost_line1 = leftmost_dark_x(&canvas, 0..40);
        let leftmost_line2 = leftmost_dark_x(&canvas, 40..80);
        assert!(
            leftmost_line2 > leftmost_line1,
            "Right anchor must push short lines rightward: line2 leftmost \
             {leftmost_line2} should be > line1 leftmost {leftmost_line1}"
        );
        // The right edges of both lines should align near text_w.
        let rightmost_line1 = rightmost_dark_x(&canvas, 0..40);
        let rightmost_line2 = rightmost_dark_x(&canvas, 40..80);
        let edge_diff = (rightmost_line1 as i32 - rightmost_line2 as i32).abs();
        assert!(
            edge_diff <= 3,
            "Right edges must align within a few px: line1 right={rightmost_line1}, \
             line2 right={rightmost_line2}"
        );
    }

    #[test]
    fn draw_lines_per_line_alignment_matches_anchor_left() {
        // Contract rule 7: for *Left positions, each line is drawn
        // at origin_x (no per-line adjustment). Short and long
        // lines share the same left edge.
        use crate::fonts::Fonts;
        let fonts = Fonts::load().unwrap();
        let scale = PxScale { x: 40.0, y: 40.0 };
        let mut canvas = RgbaImage::from_pixel(400, 200, Rgba([255, 255, 255, 255]));
        let text = "WIDE LINE\nSHORT";
        let (text_w, _h, line_h) = measure_block(&fonts.latin, scale, text);
        draw_lines_onto(
            &mut canvas,
            &fonts.latin,
            scale,
            Rgba([0, 0, 0, 255]),
            text,
            line_h,
            0,
            0,
            text_w,
            WatermarkPosition::TopLeft,
        );
        let leftmost_line1 = leftmost_dark_x(&canvas, 0..40);
        let leftmost_line2 = leftmost_dark_x(&canvas, 40..80);
        let edge_diff = (leftmost_line1 as i32 - leftmost_line2 as i32).abs();
        assert!(
            edge_diff <= 3,
            "Left edges must align within a few px: line1 left={leftmost_line1}, \
             line2 left={leftmost_line2}"
        );
    }

    fn leftmost_dark_x(img: &RgbaImage, y_range: std::ops::Range<u32>) -> u32 {
        for x in 0..img.width() {
            for y in y_range.clone() {
                let p = img.get_pixel(x, y);
                // Source canvas is white (255,255,255); dark glyph
                // pixels are anything noticeably below 128.
                if p.0[0] < 128 || p.0[1] < 128 || p.0[2] < 128 {
                    return x;
                }
            }
        }
        img.width()
    }

    fn rightmost_dark_x(img: &RgbaImage, y_range: std::ops::Range<u32>) -> u32 {
        for x in (0..img.width()).rev() {
            for y in y_range.clone() {
                let p = img.get_pixel(x, y);
                if p.0[0] < 128 || p.0[1] < 128 || p.0[2] < 128 {
                    return x;
                }
            }
        }
        0
    }

    #[test]
    fn position_bottom_right_with_overflowing_width_returns_negative_x() {
        // For *Right positions: x = iw - tw - m. Overflow makes this
        // negative. CSS puts the text element's right edge at
        // (image_right - margin), so the left edge sits at
        // (image_right - margin - text_w) which equals iw - tw - m.
        // Same formula — keep matching by NOT clamping.
        let (x, y) = compute_position(100, 100, 200, 50, WatermarkPosition::BottomRight, 10);
        assert_eq!(x, -110); // 100 - 200 - 10
        assert_eq!(y, 40); // 100 - 50 - 10
    }

    #[test]
    fn render_with_empty_text_returns_original() {
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(10, 10, Rgba([255, 255, 255, 255])));
        let cfg = VisibleConfig {
            visible_mark_text: "".to_string(),
            font_size: 12,
            color: "#000000".to_string(),
            opacity: 80,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            ..Default::default()
        };
        let out = render(&img, &cfg, &font, None).unwrap();
        assert_eq!(out.width(), 10);
        assert_eq!(out.height(), 10);
    }

    #[test]
    fn render_ascii_changes_pixels() {
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(1200, 800, Rgba([255, 255, 255, 255])));
        let cfg = VisibleConfig {
            visible_mark_text: "Lumark".to_string(),
            font_size: 32,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 8,
            ..Default::default()
        };
        let out = render(&img, &cfg, &font, None).unwrap();
        let mut darkened = false;
        for p in out.pixels() {
            if p.0 != [255, 255, 255, 255] {
                darkened = true;
                break;
            }
        }
        assert!(darkened, "expected glyphs to leave dark pixels");
    }

    #[test]
    fn scale_to_image_matches_reference_at_1000px() {
        assert_eq!(scale_to_image(32, 1000, 1000), 32);
        assert_eq!(scale_to_image(32, 1500, 1000), 32);
    }

    #[test]
    fn scale_to_image_scales_up_for_larger_images() {
        assert_eq!(scale_to_image(32, 2000, 2400), 64);
        assert_eq!(scale_to_image(20, 4000, 6000), 80);
    }

    #[test]
    fn scale_to_image_scales_down_for_smaller_images() {
        assert_eq!(scale_to_image(32, 500, 800), 16);
    }

    #[test]
    fn scale_to_image_never_collapses_to_zero() {
        assert_eq!(scale_to_image(32, 50, 50), 2);
        assert_eq!(scale_to_image(1, 100, 100), 1);
        assert_eq!(scale_to_image(0, 100, 100), 1);
    }

    #[test]
    fn rotation_buffer_side_fits_diagonal() {
        let side = rotation_buffer_side(100, 40);
        assert!(side >= 108, "got {side}");
    }

    #[test]
    fn render_then_encode_produces_a_valid_png_file() {
        // End-to-end pipeline test: render watermark, then encode to
        // disk through the export module, then re-open the result.
        // If any step silently fails, this test catches it.
        use crate::export::{encode_to_path, OutputFormat};

        let font = crate::fonts::Fonts::load().unwrap().latin;
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(1200, 800, Rgba([220, 220, 220, 255])));
        let cfg = VisibleConfig {
            visible_mark_text: "hello world".to_string(),
            font_size: 48,
            color: "#ff0000".to_string(),
            opacity: 80,
            rotation: -20.0,
            position: WatermarkPosition::Center,
            margin: 24,
            ..Default::default()
        };

        let rendered =
            render(&img, &cfg, &font, None).expect("render must not fail on a normal config");
        assert_eq!(rendered.width(), 1200);
        assert_eq!(rendered.height(), 800);

        let dir = std::env::temp_dir().join("lumark-pipeline-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("watermarked.png");
        let _ = std::fs::remove_file(&out);

        encode_to_path(&rendered, &out, OutputFormat::Png, 100)
            .expect("encode_to_path must succeed");

        assert!(
            out.exists(),
            "PNG file was not written to {}",
            out.display()
        );
        let meta = std::fs::metadata(&out).unwrap();
        assert!(
            meta.len() > 100,
            "output is suspiciously small: {} bytes",
            meta.len()
        );

        // Re-open to prove it's a valid PNG.
        let decoded = image::open(&out).expect("output must be a valid image");
        assert_eq!(decoded.width(), 1200);
        assert_eq!(decoded.height(), 800);

        // Some pixel somewhere must be red-ish from the watermark.
        let rgba = decoded.to_rgba8();
        let mut found_red = false;
        for p in rgba.pixels() {
            // Allow some antialiasing toward gray; r should dominate g/b.
            if p.0[0] > 150 && p.0[1] < 200 && p.0[2] < 200 {
                found_red = true;
                break;
            }
        }
        assert!(found_red, "no red watermark pixels found in exported file");
    }

    #[test]
    fn render_bold_buffer_preserves_user_opacity() {
        // Synthetic bold must NOT amplify the user's chosen opacity.
        // The buffer approach guarantees this: the buffer is drawn at
        // solid alpha, then alpha is scaled to user_alpha once.
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let buf = render_bold_text_buffer(
            &font,
            None,
            PxScale { x: 40.0, y: 40.0 },
            Rgba([255, 0, 0, 255]),
            128, // user_alpha = 50 %
            "test",
            40,
            // measure_block would give text_w/h but we use a generous
            // upper bound here so the test does not depend on exact
            // glyph metrics.
            200,
            48,
            WatermarkPosition::TopLeft,
        );
        // Find the maximum alpha in the buffer; it must equal user_alpha
        // (128), proving no pileup pushed any pixel above it.
        let max_alpha = buf.pixels().map(|p| p.0[3]).max().unwrap_or(0);
        assert_eq!(max_alpha, 128, "alpha pileup detected: max={max_alpha}");
    }

    #[test]
    fn position_custom_anchor_centers_text_at_fraction() {
        // Custom { x: 0.25, y: 0.75 } on a 1000×800 image should
        // place the text's centre at (250, 600), so the top-left
        // origin sits at (250 - text_w/2, 600 - text_h/2).
        let (x, y) = compute_position(
            1000,
            800,
            120,
            40,
            WatermarkPosition::Custom { x: 0.25, y: 0.75 },
            999, // margin must be ignored for Custom
        );
        assert_eq!(x, 250 - 60);
        assert_eq!(y, 600 - 20);
    }

    #[test]
    fn position_custom_off_canvas_is_honoured() {
        // Dragging past the image edge should produce off-canvas
        // origins, not clamp. Consistent with the existing overflow
        // contract for grid anchors. (CSS parity: translate(-50%, -50%)
        // on a div positioned absolutely past the parent edge keeps
        // its negative origin.)
        let (x, y) = compute_position(
            1000,
            800,
            200,
            60,
            WatermarkPosition::Custom { x: 1.2, y: -0.1 },
            0,
        );
        assert_eq!(x, 1200 - 100);
        assert_eq!(y, -80 - 30);
    }

    #[test]
    fn watermark_position_deserializes_grid_strings() {
        // Existing persisted configs use kebab-case strings; the new
        // Custom variant must NOT break that backwards compatibility.
        let p: WatermarkPosition = serde_json::from_str("\"bottom-right\"").unwrap();
        assert!(matches!(p, WatermarkPosition::BottomRight));
    }

    #[test]
    fn watermark_position_deserializes_custom_object() {
        let p: WatermarkPosition =
            serde_json::from_str("{\"custom\":{\"x\":0.3,\"y\":0.7}}").unwrap();
        match p {
            WatermarkPosition::Custom { x, y } => {
                assert!((x - 0.3).abs() < 1e-6);
                assert!((y - 0.7).abs() < 1e-6);
            }
            _ => panic!("expected Custom variant"),
        }
    }

    #[test]
    fn visible_config_deserializes_without_stroke_fields() {
        // Existing localStorage payloads predate the stroke fields.
        // Serde defaults must keep them deserializing cleanly.
        let json = r##"{
            "visibleMarkText": "hi",
            "fontSize": 32,
            "color": "#000000",
            "opacity": 80,
            "rotation": 0.0,
            "position": "center",
            "margin": 16
        }"##;
        let cfg: VisibleConfig = serde_json::from_str(json).unwrap();
        assert_eq!(cfg.stroke_width, 0);
        assert_eq!(cfg.stroke_color, "#000000");
        assert_eq!(cfg.stroke_opacity, 100);
    }

    #[test]
    fn render_with_stroke_widens_visible_footprint() {
        // A stroke around the glyphs must produce a wider painted
        // bounding box than the same render without a stroke. We
        // measure footprint by counting non-source pixels at the
        // text's row. Both renders share the same source colour, so
        // any non-source pixel is watermark-related.
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            1200,
            800,
            Rgba([200, 200, 200, 255]),
        ));

        let cfg_no_stroke = VisibleConfig {
            visible_mark_text: "AA".to_string(),
            font_size: 80,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            ..Default::default()
        };
        let cfg_with_stroke = VisibleConfig {
            stroke_width: 6,
            stroke_color: "#ff0000".to_string(),
            stroke_opacity: 100,
            ..cfg_no_stroke.clone()
        };

        let count_non_source = |rendered: &RgbaImage| -> u32 {
            let mut n = 0;
            for p in rendered.pixels() {
                if p.0 != [200, 200, 200, 255] {
                    n += 1;
                }
            }
            n
        };

        let no_stroke = render(&img, &cfg_no_stroke, &font, None).unwrap();
        let with_stroke = render(&img, &cfg_with_stroke, &font, None).unwrap();
        let n1 = count_non_source(&no_stroke);
        let n2 = count_non_source(&with_stroke);
        assert!(
            n2 > n1,
            "stroke should add painted pixels; got n1={n1}, n2={n2}"
        );
    }

    #[test]
    fn render_with_stroke_uses_stroke_colour() {
        // Fill black, stroke red — there must be red pixels in the
        // output that didn't exist without a stroke.
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            600,
            400,
            Rgba([255, 255, 255, 255]),
        ));
        let cfg = VisibleConfig {
            visible_mark_text: "B".to_string(),
            font_size: 64,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            stroke_width: 4,
            stroke_color: "#ff0000".to_string(),
            stroke_opacity: 100,
            tile: TileConfig::default(),
        };
        let out = render(&img, &cfg, &font, None).unwrap();
        let mut found_red = false;
        for p in out.pixels() {
            if p.0[0] > 180 && p.0[1] < 80 && p.0[2] < 80 && p.0[3] == 255 {
                found_red = true;
                break;
            }
        }
        assert!(found_red, "stroke colour must appear in output pixels");
    }

    #[test]
    fn render_with_custom_position_changes_visible_pixels_under_drag() {
        // Anchored top-left of frame vs anchored bottom-right —
        // the painted glyph centre should land in those quadrants
        // respectively.
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            800,
            600,
            Rgba([255, 255, 255, 255]),
        ));
        let cfg_tl = VisibleConfig {
            visible_mark_text: "X".to_string(),
            font_size: 48,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Custom { x: 0.1, y: 0.1 },
            margin: 0,
            ..Default::default()
        };
        let cfg_br = VisibleConfig {
            position: WatermarkPosition::Custom { x: 0.9, y: 0.9 },
            ..cfg_tl.clone()
        };

        let centroid = |img: &RgbaImage| -> (f32, f32) {
            let mut sx = 0.0_f32;
            let mut sy = 0.0_f32;
            let mut n = 0.0_f32;
            for (x, y, p) in img.enumerate_pixels() {
                if p.0 != [255, 255, 255, 255] {
                    sx += x as f32;
                    sy += y as f32;
                    n += 1.0;
                }
            }
            (sx / n.max(1.0), sy / n.max(1.0))
        };

        let img_tl = render(&img, &cfg_tl, &font, None).unwrap();
        let img_br = render(&img, &cfg_br, &font, None).unwrap();
        let (cx_tl, cy_tl) = centroid(&img_tl);
        let (cx_br, cy_br) = centroid(&img_br);
        // (0.1 * 800, 0.1 * 600) = (80, 60). Allow some slack for
        // glyph footprint vs centroid.
        assert!(cx_tl < 200.0 && cy_tl < 200.0, "TL centroid {cx_tl},{cy_tl}");
        assert!(cx_br > 600.0 && cy_br > 400.0, "BR centroid {cx_br},{cy_br}");
    }

    #[test]
    fn render_tile_mode_covers_entire_canvas() {
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(800, 600, Rgba([255, 255, 255, 255])));
        let cfg = VisibleConfig {
            visible_mark_text: "SAMPLE".to_string(),
            font_size: 24,
            color: "#000000".to_string(),
            opacity: 40,
            rotation: -30.0,
            position: WatermarkPosition::Center,
            margin: 0,
            tile: TileConfig {
                enabled: true,
                spacing: 150,
            },
            ..Default::default()
        };
        let out = render(&img, &cfg, &font, None).unwrap();

        // Count non-white pixels. Tile mode should produce
        // significantly more watermark coverage than a single stamp.
        let wm_pixels: u32 = out
            .pixels()
            .filter(|p| p.0 != [255, 255, 255, 255])
            .count() as u32;

        // With spacing 150 on an 800x600 image, we expect many tiles.
        // A single "SAMPLE" at font 24 is roughly 100x20 px — single
        // placement would paint ~2000 pixels. Tile mode should paint
        // at least 10x that.
        assert!(
            wm_pixels > 5_000,
            "tile mode should cover much of the canvas; got {wm_pixels} non-white pixels"
        );

        // Verify coverage in all four quadrants.
        let in_quadrant = |qx: u32, qy: u32| -> bool {
            let x_start = qx * (800 / 2);
            let y_start = qy * (600 / 2);
            for y in y_start..y_start + 300 {
                for x in x_start..x_start + 400 {
                    let p = out.get_pixel(x.min(799), y.min(599));
                    if p.0 != [255, 255, 255, 255] {
                        return true;
                    }
                }
            }
            false
        };
        assert!(in_quadrant(0, 0), "tile must reach top-left quadrant");
        assert!(in_quadrant(1, 0), "tile must reach top-right quadrant");
        assert!(in_quadrant(0, 1), "tile must reach bottom-left quadrant");
        assert!(in_quadrant(1, 1), "tile must reach bottom-right quadrant");
    }

    #[test]
    fn render_with_rotation_changes_pixel_footprint() {
        let font = crate::fonts::Fonts::load().unwrap().latin;
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(1200, 800, Rgba([255, 255, 255, 255])));
        let mut cfg = VisibleConfig {
            visible_mark_text: "lumark".to_string(),
            font_size: 80,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            ..Default::default()
        };

        let bbox = |img: &RgbaImage| -> (u32, u32) {
            let mut min_x = img.width();
            let mut min_y = img.height();
            let mut max_x = 0;
            let mut max_y = 0;
            for (x, y, p) in img.enumerate_pixels() {
                if p.0 != [255, 255, 255, 255] {
                    min_x = min_x.min(x);
                    min_y = min_y.min(y);
                    max_x = max_x.max(x);
                    max_y = max_y.max(y);
                }
            }
            (max_x.saturating_sub(min_x), max_y.saturating_sub(min_y))
        };

        let upright = render(&img, &cfg, &font, None).unwrap();
        let (uw, uh) = bbox(&upright);
        assert!(uw > uh, "upright should be wide: w={uw} h={uh}");

        cfg.rotation = 90.0;
        let rotated = render(&img, &cfg, &font, None).unwrap();
        let (rw, rh) = bbox(&rotated);
        assert!(rh > rw, "rotated should be tall: w={rw} h={rh}");
    }
}
