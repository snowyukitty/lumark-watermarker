//! Visible text watermark renderer.
//!
//! Pure image manipulation. The renderer takes a `DynamicImage`, a
//! `VisibleConfig`, and a font, and returns a new RGBA image with the
//! watermark drawn on top. No filesystem, no Tauri, no IPC.
//!
//! ## Design contract with the CSS preview
//!
//! The CSS preview overlay and this renderer **must agree pixel-for-pixel
//! on what the export will look like**. To enforce that:
//!
//! 1. `font_size` and `margin` are *not* absolute pixels — they are
//!    interpreted as "px at a 1000-px-short-edge reference image" and
//!    scaled by `scale_to_image()` against the actual image's shorter
//!    edge. The CSS preview applies the same math against the displayed
//!    JPG's client size. Same input → visually the same output.
//!    Cross-stack evidence: ImageMagick's `%[fx:min(w,h)*N/100]`,
//!    Lightroom's "Proportional" size slider, every PIL watermark recipe.
//!
//! 2. `rotation` is honoured by both sides. The CSS preview rotates the
//!    text element via `transform: rotate(Ndeg)`. This renderer draws
//!    text into a transparent buffer sized to the upright text's
//!    diagonal, rotates the buffer around its center, and composites it
//!    so the buffer's center lands at the upright text's center.
//!    That gives the same "rotated around the text's own centre,
//!    overflowing its position cell" behaviour as CSS.
//!
//! 3. **No drop shadow.** A previous version layered a semi-transparent
//!    black shadow under the foreground for visual richness. At low
//!    opacity (≤ 30 %) the shadow alpha ends up larger than the
//!    foreground alpha *relative to the chosen colour*, dragging the
//!    visible result toward black. The user reported "exported colour
//!    is wrong" — the shadow was the cause. The fix is to render the
//!    text exactly once, with exactly the colour and opacity the user
//!    asked for. The CSS preview's `text-shadow` is also removed so
//!    both sides match.

use ab_glyph::{FontVec, PxScale};
use image::imageops::overlay;
use image::{DynamicImage, Rgba, RgbaImage};
use imageproc::drawing::{draw_text_mut, text_size};
use imageproc::geometric_transformations::{rotate_about_center, Interpolation};
use serde::{Deserialize, Serialize};

/// The reference short-edge length the slider's font-size / margin values
/// are anchored to. KEEP IN SYNC with `REFERENCE_EDGE` in
/// `src/components/editor/PreviewCanvas.tsx`.
pub const REFERENCE_EDGE: f32 = 1000.0;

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
    pub visible_mark_text: String,
    pub font_size: u32,
    pub color: String,
    pub opacity: u32,
    /// Degrees, applied around the text block's centre. 0 = upright.
    pub rotation: f32,
    pub position: WatermarkPosition,
    pub margin: u32,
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

    (x.max(0), y.max(0))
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

pub fn render(
    source: &DynamicImage,
    config: &VisibleConfig,
    font: &FontVec,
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

    let (text_w, text_h, line_h) = measure_block(font, scale, &config.visible_mark_text);

    let (origin_x, origin_y) = compute_position(
        img_w,
        img_h,
        text_w,
        text_h,
        config.position,
        effective_margin,
    );

    let mut rgba = parse_hex_color(&config.color);
    let opacity_clamped = config.opacity.min(100);
    rgba.0[3] = ((opacity_clamped as f32 / 100.0) * 255.0).round() as u8;

    // Fast path: no rotation. Draw straight onto the canvas — saves an
    // allocation per image and avoids interpolation blur.
    let needs_rotation = config.rotation.abs() > 0.05;
    if !needs_rotation {
        draw_lines_onto(
            &mut canvas,
            font,
            scale,
            rgba,
            &config.visible_mark_text,
            line_h,
            origin_x,
            origin_y,
            text_w,
            config.position,
        );
        return Ok(canvas);
    }

    // Rotation path: render text into a transparent square buffer,
    // rotate around its centre, composite at the upright text's centre.
    let buf_side = rotation_buffer_side(text_w, text_h);
    let mut buffer = RgbaImage::from_pixel(buf_side, buf_side, Rgba([0, 0, 0, 0]));
    let buf_origin_x = (buf_side as i32 - text_w as i32) / 2;
    let buf_origin_y = (buf_side as i32 - text_h as i32) / 2;
    draw_lines_onto(
        &mut buffer,
        font,
        scale,
        rgba,
        &config.visible_mark_text,
        line_h,
        buf_origin_x,
        buf_origin_y,
        text_w,
        config.position,
    );

    let radians = config.rotation.to_radians();
    let rotated = rotate_about_center(
        &buffer,
        radians,
        Interpolation::Bilinear,
        Rgba([0, 0, 0, 0]),
    );

    let text_centre_x = origin_x + text_w as i32 / 2;
    let text_centre_y = origin_y + text_h as i32 / 2;
    let dst_x = (text_centre_x - rotated.width() as i32 / 2) as i64;
    let dst_y = (text_centre_y - rotated.height() as i32 / 2) as i64;
    overlay(&mut canvas, &rotated, dst_x, dst_y);

    Ok(canvas)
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
        let line_x = match position {
            WatermarkPosition::TopCenter
            | WatermarkPosition::Center
            | WatermarkPosition::BottomCenter => {
                origin_x + ((text_w as i32 - this_line_w as i32) / 2)
            }
            WatermarkPosition::TopRight
            | WatermarkPosition::CenterRight
            | WatermarkPosition::BottomRight => {
                origin_x + (text_w as i32 - this_line_w as i32)
            }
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
    fn position_clamps_when_text_overflows() {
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
    fn render_with_rotation_changes_pixel_footprint() {
        let font = crate::engine::fonts::Fonts::load().unwrap().latin;
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            1200, 800, Rgba([255, 255, 255, 255]),
        ));
        let mut cfg = VisibleConfig {
            visible_mark_text: "lumark".to_string(),
            font_size: 80,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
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

        let upright = render(&img, &cfg, &font).unwrap();
        let (uw, uh) = bbox(&upright);
        assert!(uw > uh, "upright should be wide: w={uw} h={uh}");

        cfg.rotation = 90.0;
        let rotated = render(&img, &cfg, &font).unwrap();
        let (rw, rh) = bbox(&rotated);
        assert!(rh > rw, "rotated should be tall: w={rw} h={rh}");
    }
}
