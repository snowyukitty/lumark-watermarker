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

    let scale = PxScale {
        x: config.font_size as f32,
        y: config.font_size as f32,
    };

    let (text_w, text_h, line_h) = measure_block(font, scale, &config.visible_mark_text);

    let (origin_x, origin_y) = compute_position(
        img_w,
        img_h,
        text_w,
        text_h,
        config.position,
        config.margin,
    );

    // Apply opacity to the colour alpha channel. Opacity is 0–100.
    let mut rgba = parse_hex_color(&config.color);
    let opacity_clamped = config.opacity.min(100);
    rgba.0[3] = ((opacity_clamped as f32 / 100.0) * 255.0).round() as u8;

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
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            200, 80, Rgba([255, 255, 255, 255]),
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
        // At least one pixel must no longer be pure white.
        let mut darkened = false;
        for p in out.pixels() {
            if p.0 != [255, 255, 255, 255] {
                darkened = true;
                break;
            }
        }
        assert!(darkened, "expected glyphs to leave dark pixels");
    }
}
