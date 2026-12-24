//! Reading the user's pictures the way every other viewer shows them.
//!
//! Cameras and phones store portrait shots sideways with an EXIF note
//! saying which way is up, and wide-gamut photos carry a colour profile.
//! Exports drop EXIF, so ignoring the note would publish the picture
//! lying on its side, and dropping the profile would dull its colours.

use std::path::Path;

use image::metadata::Orientation;
use image::{DynamicImage, ImageDecoder, ImageReader, RgbaImage};

use crate::color::Conversion;

/// Longest side kept from a logo. The preview has to hold it in WASM
/// memory, and export must use the same pixels to come out the same size.
const LOGO_MAX_EDGE: u32 = 2000;

/// A decoded picture, upright.
pub struct SourceImage {
    pub image: DynamicImage,
    /// ICC profile to carry over to the export, if it describes RGB.
    pub icc: Option<Vec<u8>>,
}

fn decoder(path: &Path) -> Result<impl ImageDecoder + '_, String> {
    // Trust the bytes over the extension: a PNG saved as .jpg still opens.
    ImageReader::open(path)
        .and_then(|reader| reader.with_guessed_format())
        .map_err(|e| e.to_string())?
        .into_decoder()
        .map_err(|e| e.to_string())
}

/// Decode a picture and turn it upright.
pub fn open(path: &Path) -> Result<SourceImage, String> {
    let mut decoder = decoder(path)?;
    // Broken metadata is no reason to refuse a picture that decodes.
    let orientation = decoder.orientation().unwrap_or(Orientation::NoTransforms);
    let icc = decoder.icc_profile().unwrap_or(None).filter(|p| is_rgb_profile(p));
    let mut image = DynamicImage::from_decoder(decoder).map_err(|e| e.to_string())?;
    image.apply_orientation(orientation);
    Ok(SourceImage { image, icc })
}

/// Width and height of the upright picture, read from its header.
pub fn dimensions(path: &Path) -> Result<(u32, u32), String> {
    use Orientation::*;
    let mut decoder = decoder(path)?;
    let (w, h) = decoder.dimensions();
    Ok(match decoder.orientation().unwrap_or(NoTransforms) {
        Rotate90 | Rotate270 | Rotate90FlipH | Rotate270FlipH => (h, w),
        NoTransforms | Rotate180 | FlipHorizontal | FlipVertical => (w, h),
    })
}

/// Decode a logo or signature at the size both preview and export use.
pub fn open_logo(path: &Path) -> Result<RgbaImage, String> {
    let SourceImage { image, icc } = open(path)?;
    let image = if image.width().max(image.height()) > LOGO_MAX_EDGE {
        image.resize(LOGO_MAX_EDGE, LOGO_MAX_EDGE, image::imageops::FilterType::Lanczos3)
    } else {
        image
    };
    let mut image = image.into_rgba8();
    // Everything Lumark adds to a picture is handled as sRGB.
    if let Some(conversion) = icc.as_deref().and_then(Conversion::to_srgb) {
        conversion.image(&mut image)?;
    }
    Ok(image)
}

/// An export is always RGB. A CMYK or grey profile would describe
/// different numbers from the ones in the file.
fn is_rgb_profile(profile: &[u8]) -> bool {
    profile.get(16..20) == Some(b"RGB ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::codecs::jpeg::JpegEncoder;
    use image::{ExtendedColorType, ImageEncoder, Rgb, RgbImage};

    /// EXIF block holding nothing but an orientation tag.
    fn exif(orientation: u8) -> Vec<u8> {
        let mut tiff = b"II*\0\x08\0\0\0\x01\0".to_vec();
        tiff.extend([0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0, 0, 0, 0, 0]);
        tiff
    }

    fn profile(space: &[u8; 4]) -> Vec<u8> {
        let mut icc = vec![0u8; 128];
        icc[16..20].copy_from_slice(space);
        icc
    }

    fn write_jpeg(name: &str, orientation: u8, icc: Option<Vec<u8>>) -> std::path::PathBuf {
        // Stored 60 x 40 with a red left half.
        let img = RgbImage::from_fn(60, 40, |x, _| {
            if x < 30 { Rgb([220, 20, 20]) } else { Rgb([20, 20, 220]) }
        });
        let dir = std::env::temp_dir().join("lumark-source-test");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(name);
        let mut encoder =
            JpegEncoder::new_with_quality(std::fs::File::create(&path).unwrap(), 95);
        encoder.set_exif_metadata(exif(orientation)).unwrap();
        if let Some(icc) = icc {
            encoder.set_icc_profile(icc).unwrap();
        }
        encoder.write_image(img.as_raw(), 60, 40, ExtendedColorType::Rgb8).unwrap();
        path
    }

    #[test]
    fn sideways_photos_are_turned_upright() {
        // 6 means "turn clockwise": the stored left side becomes the top.
        let path = write_jpeg("portrait.jpg", 6, None);
        assert_eq!(dimensions(&path).unwrap(), (40, 60));
        let img = open(&path).unwrap().image.to_rgb8();
        assert_eq!(img.dimensions(), (40, 60));
        assert!(img.get_pixel(20, 5).0[0] > 180, "red half belongs at the top");
        assert!(img.get_pixel(20, 55).0[2] > 180, "blue half belongs at the bottom");
    }

    #[test]
    fn upright_photos_are_left_alone() {
        let path = write_jpeg("landscape.jpg", 1, None);
        assert_eq!(dimensions(&path).unwrap(), (60, 40));
        assert_eq!(open(&path).unwrap().image.width(), 60);
    }

    #[test]
    fn only_rgb_profiles_are_carried_over() {
        let rgb = write_jpeg("rgb.jpg", 1, Some(profile(b"RGB ")));
        assert_eq!(open(&rgb).unwrap().icc, Some(profile(b"RGB ")));
        let cmyk = write_jpeg("cmyk.jpg", 1, Some(profile(b"CMYK")));
        assert_eq!(open(&cmyk).unwrap().icc, None);
    }

    #[test]
    fn a_wrong_extension_still_opens() {
        let path = std::env::temp_dir().join("lumark-source-png-in-disguise.jpg");
        RgbaImage::new(7, 5)
            .save_with_format(&path, image::ImageFormat::Png)
            .unwrap();
        assert_eq!(dimensions(&path).unwrap(), (7, 5));
    }

    #[test]
    fn oversized_logos_shrink_once_for_everyone() {
        let path = std::env::temp_dir().join("lumark-source-big-logo.png");
        RgbaImage::new(4000, 1000).save(&path).unwrap();
        assert_eq!(open_logo(&path).unwrap().dimensions(), (2000, 500));
    }
}
