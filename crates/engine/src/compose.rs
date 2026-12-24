//! Every visible layer, in order. The WASM preview, the desktop export
//! and the CLI all call [`draw_marks`], so they cannot disagree about
//! what goes on top of what.

use image::RgbaImage;

use crate::fonts::Fonts;
use crate::image_overlay::{render_image_overlay, ImageWatermarkConfig};
use crate::tone::ToneMap;
use crate::visible::{render_onto, InkMode, VisibleConfig};

/// Draw the logo, then the text on top of it. Returns whether any of it
/// landed on the picture.
///
/// `tone` describes the original picture. Pass `None` when `canvas` is
/// that picture at full size.
pub fn draw_marks(
    canvas: &mut RgbaImage,
    visible: &VisibleConfig,
    logo: Option<(&RgbaImage, &ImageWatermarkConfig)>,
    fonts: &Fonts,
    tone: Option<&ToneMap>,
) -> Result<bool, String> {
    // Measure before the logo lands, or the text would adapt to the logo
    // in one path and to the picture in the other.
    let measured = (tone.is_none() && logo.is_some() && visible.ink == InkMode::Auto)
        .then(|| ToneMap::from_image(canvas));
    let logo_drawn = match logo {
        Some((logo, config)) => render_image_overlay(canvas, logo, config)?,
        None => false,
    };
    Ok(render_onto(canvas, visible, fonts, tone.or(measured.as_ref()))? || logo_drawn)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::visible::WatermarkPosition;
    use image::Rgba;

    #[test]
    fn ink_is_chosen_from_the_picture_and_not_from_the_logo() {
        let mut canvas = RgbaImage::from_pixel(1000, 1000, Rgba([20, 20, 20, 255]));
        let white_logo = RgbaImage::from_pixel(1000, 1000, Rgba([255, 255, 255, 255]));
        let logo_config = ImageWatermarkConfig {
            enabled: true,
            opacity: 100,
            position: WatermarkPosition::Center,
            ..Default::default()
        };
        let visible = VisibleConfig {
            visible_mark_text: "Mark".into(),
            font_size: 200,
            ink: InkMode::Auto,
            ..Default::default()
        };
        let fonts = Fonts::load().unwrap();
        draw_marks(&mut canvas, &visible, Some((&white_logo, &logo_config)), &fonts, None).unwrap();
        assert!(
            canvas.pixels().all(|p| p.0[0] > 250),
            "the dark picture under the logo calls for light ink"
        );
    }
}
