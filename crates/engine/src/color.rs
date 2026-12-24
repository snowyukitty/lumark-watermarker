//! Colour profiles. Colours in Lumark's settings are sRGB, and so is the
//! canvas of the preview. A wide-gamut photo keeps its own profile in the
//! export, so the mark's colours are translated into that profile: the
//! same numbers would show as a different, usually stronger colour.

use std::sync::Arc;

use image::{Rgba, RgbaImage};
use moxcms::{ColorProfile, Layout, Transform8BitExecutor, TransformOptions};

use crate::visible::{parse_hex_color, VisibleConfig};

/// Translates 8-bit colours from one profile to another. Alpha is kept.
pub struct Conversion(Arc<Transform8BitExecutor>);

impl Conversion {
    /// From sRGB into the profile `icc`. `None` when the profile cannot be
    /// read; viewers ignore such a profile, so nothing needs translating.
    pub fn from_srgb(icc: &[u8]) -> Option<Self> {
        let profile = ColorProfile::new_from_slice(icc).ok()?;
        Self::between(&ColorProfile::new_srgb(), &profile)
    }

    /// From the profile `icc` into sRGB.
    pub fn to_srgb(icc: &[u8]) -> Option<Self> {
        let profile = ColorProfile::new_from_slice(icc).ok()?;
        Self::between(&profile, &ColorProfile::new_srgb())
    }

    fn between(from: &ColorProfile, to: &ColorProfile) -> Option<Self> {
        from.create_transform_8bit(Layout::Rgba, to, Layout::Rgba, TransformOptions::default())
            .ok()
            .map(Conversion)
    }

    pub fn image(&self, image: &mut RgbaImage) -> Result<(), String> {
        let source = image.clone();
        self.0
            .transform(source.as_raw(), image)
            .map_err(|e| format!("Colour conversion failed: {e}"))
    }

    fn hex(&self, color: &str) -> Result<String, String> {
        let mut pixel = RgbaImage::from_pixel(1, 1, parse_hex_color(color));
        self.image(&mut pixel)?;
        let Rgba([r, g, b, _]) = pixel.get_pixel(0, 0);
        Ok(format!("#{r:02X}{g:02X}{b:02X}"))
    }

    /// The same mark with its fixed colours translated. Automatic ink is
    /// close to black and white, which are the same in every RGB profile.
    pub fn config(&self, config: &VisibleConfig) -> Result<VisibleConfig, String> {
        Ok(VisibleConfig {
            color: self.hex(&config.color)?,
            stroke_color: self.hex(&config.stroke_color)?,
            ..config.clone()
        })
    }
}
