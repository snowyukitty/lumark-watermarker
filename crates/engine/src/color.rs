//! Colour profiles. The preview canvas is sRGB, so marks are always drawn
//! in sRGB: blending in another space gives another colour wherever a
//! mark is partly transparent. A photo with its own RGB profile is
//! translated for the drawing, and only the pixels under a mark are
//! written back. Everything else stays exactly as it was.

use std::sync::Arc;

use image::RgbaImage;
use moxcms::{ColorProfile, Layout, Transform8BitExecutor, TransformOptions};

struct Conversion(Arc<Transform8BitExecutor>);

impl Conversion {
    fn between(from: &ColorProfile, to: &ColorProfile) -> Option<Self> {
        from.create_transform_8bit(Layout::Rgba, to, Layout::Rgba, TransformOptions::default())
            .ok()
            .map(Conversion)
    }

    fn row(&self, from: &[u8], to: &mut [u8]) -> Result<(), String> {
        self.0.transform(from, to).map_err(|e| format!("Colour conversion failed: {e}"))
    }
}

/// The colour space of one photo.
pub struct PhotoSpace {
    to_srgb: Conversion,
    from_srgb: Conversion,
}

impl PhotoSpace {
    /// `None` when the profile cannot be used. Viewers ignore such a
    /// profile, so the numbers already are what people see.
    pub fn new(icc: &[u8]) -> Option<Self> {
        let photo = ColorProfile::new_from_slice(icc).ok()?;
        let srgb = ColorProfile::new_srgb();
        Some(Self {
            to_srgb: Conversion::between(&photo, &srgb)?,
            from_srgb: Conversion::between(&srgb, &photo)?,
        })
    }

    /// The photo as an sRGB screen shows it.
    pub fn to_srgb(&self, photo: &RgbaImage) -> Result<RgbaImage, String> {
        let mut shown = RgbaImage::new(photo.width(), photo.height());
        let row = photo.width().max(1) as usize * 4;
        for (from, to) in photo.as_raw().chunks_exact(row).zip(shown.chunks_exact_mut(row)) {
            self.to_srgb.row(from, to)?;
        }
        Ok(shown)
    }

    /// Bring what was drawn on `marked`, which began as
    /// [`to_srgb`](Self::to_srgb) of `photo`, back into the photo.
    pub fn take_over(&self, photo: &mut RgbaImage, marked: &RgbaImage) -> Result<(), String> {
        let row = photo.width().max(1) as usize * 4;
        let (mut before, mut after) = (vec![0; row], vec![0; row]);
        for (photo, marked) in photo.chunks_exact_mut(row).zip(marked.as_raw().chunks_exact(row)) {
            self.to_srgb.row(photo, &mut before)?;
            if before == marked {
                continue;
            }
            self.from_srgb.row(marked, &mut after)?;
            for x in (0..row).step_by(4) {
                let pixel = x..x + 4;
                if before[pixel.clone()] != marked[pixel.clone()] {
                    photo[pixel.clone()].copy_from_slice(&after[pixel]);
                }
            }
        }
        Ok(())
    }
}
