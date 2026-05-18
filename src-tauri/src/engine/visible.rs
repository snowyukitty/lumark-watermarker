//! Visible text watermark renderer.
//!
//! Pure image manipulation. The renderer takes a `DynamicImage`, a
//! `VisibleConfig`, and a font, and returns a new RGBA image with the
//! watermark drawn on top. No filesystem, no Tauri, no IPC.
//!
//! ## Rotation status (v0.1 / Milestone B)
//!
//! Rotation is **preview-only** in the exported file. The frontend
//! preview overlay rotates via CSS, but the Rust engine renders text
//! upright. This is intentional honesty — see `docs/handoff-to-codex.md`.
//! When export rotation is implemented (post-Milestone B), the
//! `rotation` field on `VisibleConfig` will be honoured.

use ab_glyph::{FontVec, PxScale};
use image::{DynamicImage, Rgba, RgbaImage};
use imageproc::drawing::{draw_text_mut, text_size};
use serde::{Deserialize, Serialize};

/// The reference short-edge length the slider's font-size / margin values
/// are anchored to. Picking 1000 means: a `font_size: 32` looks like
/// 32 px on a 1000 × N image, 64 px on a 2000 × N image, 16 px on a
/// 500 × N image — and matches what the user saw in the CSS preview.
///
/// This is the universal pattern across ImageMagick
/// (`%[fx:min(w,h)*N/100]`), Lightroom's Proportional Size slider, and
/// Pillow watermark recipes. Without it the export looks completely
/// different from the preview, which a user reported as "the output
/// image style is completely different from what was displayed".
pub const REFERENCE_EDGE: f32 = 1000.0;

/// Scale a slider value (font_size / margin) by the image's shorter edge
/// against `REFERENCE_EDGE`. Returns at least 1 so a degenerate input
/// can't make text disappear entirely.
fn scale_to_image(slider: u32, image_w: u32, image_h: u32) -> u32 {
    let short = image_w.min(image_h) as f32;
    let scaled = (slider as f32) * (short / REFERENCE_EDGE);
    scaled.round().max(1.0) as u32
}

/// Nine-grid placement, matching the frontend `WatermarkPosition` type.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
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
}

/// Frontend `VisibleWatermarkConfig` mirror.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VisibleConfig {
    /// Text shown on the image. May contain `\n` for multi-line.
    pub visible_mark_text: String,
    /// Font size in pixels.
    pub font_size: u32,
    /// `#RRGGBB` or `#RGB` colour.
    pub color: String,
    /// 0–100 percent.
    pub opacity: u32,
    /// Preview-only in v0.1. Honoured by CSS overlay, ignored by export.
    pub rotation: f32,
    /// Anchor cell on the 9-grid.
    pub position: WatermarkPosition,
    /// Distance from the edge in pixels (also used as the inset for
    /// center-edge positions).
    pub margin: u32,
}

/// Decode a `#RGB` / `#RRGGBB` colour string into `Rgba<u8>` at full alpha.
/// Returns black on malformed input — the caller can validate up-front if
/// it wants to reject instead.
pub fn parse_hex_color(s: &str) -> Rgba<u8> {
    let s = s.trim_start_matches('#');
    let bytes = match s.len() {
        3 => {
            // expand #RGB → #RRGGBB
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

/// Compute the (x, y) top-left corner where a text block of size
/// `(text_w, text_h)` should be placed inside an image of size
/// `(image_w, image_h)`, given a 9-grid `position` and edge `margin`.
///
/// Coordinates are clamped so the text never starts off the canvas, even
/// when the text block would be wider/taller than the available area.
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
    let x = match position {
        TopLeft | CenterLeft | BottomLeft => m,
        TopCenter | Center | BottomCenter => (iw - tw) / 2,
        TopRight | CenterRight | BottomRight => iw - tw - m,
    };
    let y = match position {
        TopLeft | TopCenter | TopRight => m,
        CenterLeft | Center | CenterRight => (ih - th) / 2,
        BottomLeft | BottomCenter | BottomRight => ih - th - m,
    };

    // Clamp so we never start drawing outside the image. (We still allow
    // text that is wider than the image to overflow to the right/bottom
    // — that's a layout problem the caller can solve by lowering the
    // font size.)
    (x.max(0), y.max(0))
}

/// Measure the bounding box of `text` when laid out with `scale` on
/// `font`, supporting `\n`-separated lines. Returns `(width, height,
/// line_height)`.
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

/// Render the visible watermark onto `source` and return the result as a
/// new `RgbaImage`. The input is converted to RGBA internally.
///
/// Errors propagate from the font selector when CJK text is requested
/// without a CJK font available.
pub fn render(
    source: &DynamicImage,
    config: &VisibleConfig,
    font: &FontVec,
) -> Result<RgbaImage, String> {
    let mut canvas: RgbaImage = source.to_rgba8();

    if config.visible_mark_text.trim().is_empty() {
        // No text to draw — return the original untouched. Caller is
        // responsible for refusing to export an empty watermark.
        return Ok(canvas);
    }

    let (img_w, img_h) = (canvas.width(), canvas.height());

    // Reinterpret the slider values as "reference-1000 px" so a 32 picked
    // on the preview maps to 32 px on a 1000-px-short-edge image and
    // scales up/down for larger/smaller sources. Without this the export
    // would render at literal absolute pixels and look wildly different
    // from what the user saw in the CSS overlay.
    let effective_font = scale_to_image(config.font_size, img_w, img_h);
    let effective_margin = scale_to_image(config.margin, img_w, img_h);
    // Shadow offset scales the same way so it stays visible at all sizes.
    let shadow_offset = (effective_font as f32 / 32.0).round().max(1.0) as i32;

    let scale = PxScale {
        x: effective_font as f32,
        y: effective_font as f32,
    };

    let (text_w, text_h, line_h) = measure_block(font, scale, &config.visible_mark_text);

    let (origin_x, origin_y) = compute_position(
        img_w,
        img_h,
        text_w,
        text_h,
        config.position,
        effective_margin,
    );

    // Apply opacity to the colour alpha channel. Opacity is 0–100.
    let mut rgba = parse_hex_color(&config.color);
    let opacity_clamped = config.opacity.min(100);
    rgba.0[3] = ((opacity_clamped as f32 / 100.0) * 255.0).round() as u8;

    // Soft drop shadow matches the CSS preview's text-shadow so the
    // exported file reads the same against busy / light backgrounds.
    let shadow_alpha = ((opacity_clamped as f32 / 100.0) * 110.0).round() as u8;
    let shadow_rgba = Rgba([0, 0, 0, shadow_alpha]);

    // Draw each line on its own row.
    for (i, line) in config.visible_mark_text.split('\n').enumerate() {
        if line.is_empty() {
            continue;
        }
        let line_y = origin_y + (i as i32) * (line_h as i32);

        // Per-line horizontal centering when the block-level alignment is
        // a center column (matches what users expect for multi-line CJK).
        let (this_line_w, _h) = text_size(scale, font, line);
        let line_x = match config.position {
            WatermarkPosition::TopCenter
            | WatermarkPosition::Center
            | WatermarkPosition::BottomCenter => {
                // Recenter each line within the block width.
                origin_x + ((text_w as i32 - this_line_w as i32) / 2)
            }
            WatermarkPosition::TopRight
            | WatermarkPosition::CenterRight
            | WatermarkPosition::BottomRight => {
                origin_x + (text_w as i32 - this_line_w as i32)
            }
            _ => origin_x,
        };

        // Shadow pass first.
        draw_text_mut(
            &mut canvas,
            shadow_rgba,
            line_x + shadow_offset,
            line_y + shadow_offset,
            scale,
            font,
            line,
        );
        // Foreground pass on top.
        draw_text_mut(&mut canvas, rgba, line_x, line_y, scale, font, line);
    }

    Ok(canvas)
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
    fn position_clamps_when_text_overflows() {
        // Text wider than image: x should not become negative.
        let (x, y) = compute_position(100, 100, 200, 50, WatermarkPosition::TopLeft, 10);
        assert_eq!(x, 10);
        assert_eq!(y, 10);
    }

    #[test]
    fn render_with_empty_text_returns_original() {
        let font = crate::engine::fonts::Fonts::load().unwrap().latin;
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            10, 10, Rgba([255, 255, 255, 255]),
        ));
        let cfg = VisibleConfig {
            visible_mark_text: "".to_string(),
            font_size: 12,
            color: "#000000".to_string(),
            opacity: 80,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
        };
        let out = render(&img, &cfg, &font).unwrap();
        assert_eq!(out.width(), 10);
        assert_eq!(out.height(), 10);
    }

    #[test]
    fn render_ascii_changes_pixels() {
        let font = crate::engine::fonts::Fonts::load().unwrap().latin;
        // Realistic image size: short edge 800 → font scales 32 → 26 px
        // which is large enough to leave visible glyphs.
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            1200, 800, Rgba([255, 255, 255, 255]),
        ));
        let cfg = VisibleConfig {
            visible_mark_text: "Lumark".to_string(),
            font_size: 32,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 8,
        };
        let out = render(&img, &cfg, &font).unwrap();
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
        // At the reference dimension, slider value == effective px.
        assert_eq!(scale_to_image(32, 1000, 1000), 32);
        assert_eq!(scale_to_image(32, 1500, 1000), 32); // short edge is 1000
    }

    #[test]
    fn scale_to_image_scales_up_for_larger_images() {
        // 2000-px short edge → 2x the slider value.
        assert_eq!(scale_to_image(32, 2000, 2400), 64);
        // 4000-px short edge → 4x.
        assert_eq!(scale_to_image(20, 4000, 6000), 80);
    }

    #[test]
    fn scale_to_image_scales_down_for_smaller_images() {
        // 500-px short edge → half the slider value.
        assert_eq!(scale_to_image(32, 500, 800), 16);
    }

    #[test]
    fn scale_to_image_never_collapses_to_zero() {
        // A tiny image must still render *something* rather than skip
        // rendering silently.
        assert_eq!(scale_to_image(32, 50, 50), 2);
        assert_eq!(scale_to_image(1, 100, 100), 1);
        assert_eq!(scale_to_image(0, 100, 100), 1);
    }
}
