//! Image watermark (logo/signature) overlay renderer.
//!
//! Composites a small RGBA overlay image onto a canvas at a
//! chosen position, scale, and opacity. Reuses the same
//! positioning and proportional-scaling system as the text
//! watermark in `visible.rs`.

use image::imageops::{overlay, FilterType};
use image::RgbaImage;
use serde::{Deserialize, Serialize};

use crate::visible::{compute_position, scale_to_image, WatermarkPosition, REFERENCE_EDGE};

fn default_opacity() -> u32 {
    80
}
fn default_scale() -> u32 {
    100
}
fn default_position() -> WatermarkPosition {
    WatermarkPosition::BottomRight
}
fn default_margin() -> u32 {
    24
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageWatermarkConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_opacity")]
    pub opacity: u32,
    /// Scale as percentage of the overlay's natural size at
    /// REFERENCE_EDGE. 100 = natural size on a 1000-px-short-edge
    /// image; proportionally larger/smaller on other sizes.
    #[serde(default = "default_scale")]
    pub scale: u32,
    #[serde(default = "default_position")]
    pub position: WatermarkPosition,
    #[serde(default = "default_margin")]
    pub margin: u32,
}

impl Default for ImageWatermarkConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            opacity: default_opacity(),
            scale: default_scale(),
            position: default_position(),
            margin: default_margin(),
        }
    }
}

/// Composite `overlay_src` onto `canvas` according to `config`.
///
/// Called BEFORE the text watermark so text sits on top for
/// readability.
pub fn render_image_overlay(
    canvas: &mut RgbaImage,
    overlay_src: &RgbaImage,
    config: &ImageWatermarkConfig,
) -> Result<(), String> {
    render_image_overlay_with_dimensions(canvas, overlay_src, overlay_src.dimensions(), config)
}

/// Preview pixels may be downsampled, but placement uses the original asset size.
/// Native export retains the full asset, preserving detail without changing scale.
pub fn render_image_overlay_with_dimensions(
    canvas: &mut RgbaImage,
    overlay_src: &RgbaImage,
    logical_dimensions: (u32, u32),
    config: &ImageWatermarkConfig,
) -> Result<(), String> {
    crate::validation::image(config)?;
    if !config.enabled {
        return Ok(());
    }
    if overlay_src.width() == 0 || overlay_src.height() == 0 {
        return Ok(());
    }

    let (img_w, img_h) = (canvas.width(), canvas.height());
    let short = img_w.min(img_h) as f32;
    let ratio = short / REFERENCE_EDGE;

    // Scale the overlay proportionally. At scale=100 on a 1000-px
    // short-edge image the overlay keeps its natural dimensions.
    let scale_factor = (config.scale.clamp(1, 500) as f32 / 100.0) * ratio;
    let new_w = ((logical_dimensions.0 as f32) * scale_factor)
        .round()
        .max(1.0) as u32;
    let new_h = ((logical_dimensions.1 as f32) * scale_factor)
        .round()
        .max(1.0) as u32;

    if u64::from(new_w) * u64::from(new_h) > 64_000_000 {
        return Err("Logo render exceeds the 64 megapixel limit. Reduce its scale.".into());
    }

    let scaled = image::imageops::resize(overlay_src, new_w, new_h, FilterType::Lanczos3);

    let effective_margin = scale_to_image(config.margin, img_w, img_h);
    let (ox, oy) = compute_position(
        img_w,
        img_h,
        new_w,
        new_h,
        config.position,
        effective_margin,
    );

    // Apply opacity: scale the alpha channel of each pixel.
    let opacity_clamped = config.opacity.min(100);
    let mut composited = scaled;
    if opacity_clamped < 100 {
        let alpha_scale = opacity_clamped as f32 / 100.0;
        for px in composited.pixels_mut() {
            px.0[3] = ((px.0[3] as f32) * alpha_scale).round() as u8;
        }
    }

    overlay(canvas, &composited, ox as i64, oy as i64);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::Rgba;

    #[test]
    fn downsampled_logo_preserves_logical_footprint() {
        let large = RgbaImage::from_pixel(4000, 800, Rgba([255, 0, 0, 255]));
        let small = RgbaImage::from_pixel(2000, 400, Rgba([255, 0, 0, 255]));
        let config = ImageWatermarkConfig {
            enabled: true,
            scale: 10,
            opacity: 100,
            ..Default::default()
        };
        let mut native = white_canvas(1000, 600);
        let mut preview = native.clone();
        render_image_overlay(&mut native, &large, &config).unwrap();
        render_image_overlay_with_dimensions(&mut preview, &small, large.dimensions(), &config)
            .unwrap();
        assert_eq!(native, preview);
    }

    fn white_canvas(w: u32, h: u32) -> RgbaImage {
        RgbaImage::from_pixel(w, h, Rgba([255, 255, 255, 255]))
    }

    fn red_logo(w: u32, h: u32) -> RgbaImage {
        RgbaImage::from_pixel(w, h, Rgba([255, 0, 0, 255]))
    }

    #[test]
    fn no_op_when_disabled() {
        let mut canvas = white_canvas(800, 600);
        let original = canvas.clone();
        let logo = red_logo(100, 100);
        let config = ImageWatermarkConfig::default(); // enabled = false
        render_image_overlay(&mut canvas, &logo, &config).unwrap();
        assert_eq!(canvas, original);
    }

    #[test]
    fn composites_pixels_when_enabled() {
        let mut canvas = white_canvas(1000, 1000);
        let logo = red_logo(50, 50);
        let config = ImageWatermarkConfig {
            enabled: true,
            opacity: 100,
            scale: 100,
            position: WatermarkPosition::Center,
            margin: 0,
        };
        render_image_overlay(&mut canvas, &logo, &config).unwrap();
        let mut found_red = false;
        for p in canvas.pixels() {
            if p.0[0] > 200 && p.0[1] < 50 && p.0[2] < 50 {
                found_red = true;
                break;
            }
        }
        assert!(found_red, "logo pixels must appear on canvas");
    }

    #[test]
    fn opacity_reduces_alpha() {
        let mut canvas = white_canvas(1000, 1000);
        let logo = red_logo(50, 50);
        let config = ImageWatermarkConfig {
            enabled: true,
            opacity: 50,
            scale: 100,
            position: WatermarkPosition::Center,
            margin: 0,
        };
        render_image_overlay(&mut canvas, &logo, &config).unwrap();
        // With 50% opacity on a white canvas, red channel should be
        // blended: ~255*0.5 + 255*0.5 = 255 for R, ~128+128=255 for G/B
        // Actually: overlay alpha blending: result_r = r*a + bg*(1-a)
        // = 255*0.5 + 255*0.5 = 255 (but G/B = 0*0.5 + 255*0.5 = 127)
        let mut found_blended = false;
        for p in canvas.pixels() {
            if p.0[1] > 100 && p.0[1] < 200 && p.0[2] > 100 && p.0[2] < 200 {
                found_blended = true;
                break;
            }
        }
        assert!(
            found_blended,
            "50% opacity should blend logo with background"
        );
    }

    #[test]
    fn scales_proportionally_on_larger_image() {
        let mut canvas = white_canvas(2000, 2000);
        let logo = red_logo(50, 50);
        let config = ImageWatermarkConfig {
            enabled: true,
            opacity: 100,
            scale: 100,
            position: WatermarkPosition::TopLeft,
            margin: 0,
        };
        render_image_overlay(&mut canvas, &logo, &config).unwrap();
        // On a 2000px image, ratio=2.0, so a 50x50 logo becomes 100x100.
        // Count red pixels — should be roughly 100*100=10000.
        let red_count: u32 = canvas
            .pixels()
            .filter(|p| p.0[0] > 200 && p.0[1] < 50)
            .count() as u32;
        assert!(
            red_count > 8000 && red_count < 12000,
            "expected ~10000 red pixels, got {red_count}"
        );
    }

    #[test]
    fn position_bottom_right_places_logo_near_corner() {
        let mut canvas = white_canvas(1000, 1000);
        let logo = red_logo(50, 50);
        let config = ImageWatermarkConfig {
            enabled: true,
            opacity: 100,
            scale: 100,
            position: WatermarkPosition::BottomRight,
            margin: 10,
        };
        render_image_overlay(&mut canvas, &logo, &config).unwrap();
        // The logo should be near (940, 940). Check that pixel at (950, 960)
        // is red-ish and pixel at (100, 100) is still white.
        let corner_px = canvas.get_pixel(960, 960);
        let far_px = canvas.get_pixel(100, 100);
        assert!(
            corner_px.0[0] > 200 && corner_px.0[1] < 50,
            "bottom-right corner should have logo: {:?}",
            corner_px
        );
        assert_eq!(far_px.0, [255, 255, 255, 255], "far pixel should be white");
    }

    #[test]
    fn empty_overlay_is_no_op() {
        let mut canvas = white_canvas(800, 600);
        let original = canvas.clone();
        let empty = RgbaImage::new(0, 0);
        let config = ImageWatermarkConfig {
            enabled: true,
            ..Default::default()
        };
        render_image_overlay(&mut canvas, &empty, &config).unwrap();
        assert_eq!(canvas, original);
    }
}
