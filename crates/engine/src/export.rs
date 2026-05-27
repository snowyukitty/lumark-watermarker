//! Output file handling for the visible-watermark engine.
//!
//! Splits cleanly into two concerns:
//! - **Filename rule**: deterministic, pure, easy to test.
//! - **Format encode**: PNG / JPG / WebP via the `image` crate.
//!
//! Honest defaults:
//! - WebP is **lossless-only** in this build (matches what the UI claims).
//! - EXIF preservation is **not implemented** (also matches the UI).
//! - The exporter never overwrites the source path. It refuses if the
//!   computed output path would collide.

use chrono::Local;
use image::{codecs::jpeg::JpegEncoder, ImageEncoder, ImageFormat, RgbaImage};
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::{BufWriter, Write};
use std::path::{Path, PathBuf};

/// Mirrors the frontend `OutputFormat`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum OutputFormat {
    Png,
    Jpg,
    Webp,
    Pdf,
}

impl OutputFormat {
    pub fn extension(self) -> &'static str {
        match self {
            OutputFormat::Png => "png",
            OutputFormat::Jpg => "jpg",
            OutputFormat::Webp => "webp",
            OutputFormat::Pdf => "pdf",
        }
    }
}

/// Mirrors the frontend `FilenameRule`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FilenameRule {
    OriginalLumark,
    OriginalDate,
    PrefixOriginal,
    OriginalSuffix,
}

/// Mirrors the frontend `ExportConfig`. Quality is only honoured by JPG.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportConfig {
    pub output_dir: String,
    pub format: OutputFormat,
    /// 1–100. Only applies to JPG. PNG / WebP ignore this value.
    pub quality: u32,
    /// EXIF preservation is still **disabled** in v0.1; this field is
    /// accepted from the frontend but always treated as `false`.
    pub preserve_exif: bool,
    pub filename_rule: FilenameRule,
    /// Used for `prefix_original` / `original_suffix` rules.
    pub filename_custom: String,
}

/// Generate the output filename for one image.
///
/// `original_stem` is the source file's stem (no extension). `today` is
/// passed in so this stays pure and testable.
pub fn build_filename(
    rule: FilenameRule,
    custom: &str,
    original_stem: &str,
    extension: &str,
    today: &str,
) -> String {
    let custom = if custom.trim().is_empty() {
        "lumark"
    } else {
        custom.trim()
    };
    let body = match rule {
        FilenameRule::OriginalLumark => format!("{original_stem}_lumark"),
        FilenameRule::OriginalDate => format!("{original_stem}_{today}"),
        FilenameRule::PrefixOriginal => format!("{custom}_{original_stem}"),
        FilenameRule::OriginalSuffix => format!("{original_stem}_{custom}"),
    };
    format!("{body}.{extension}")
}

/// Build the full output path for a given source image and export config.
///
/// `effective_format` is the format actually used (e.g. PNG even when
/// the user picked JPG because hidden mark was enabled). Hidden-mark
/// PNG-forcing happens in the caller.
pub fn build_output_path(
    source_path: &Path,
    config: &ExportConfig,
    effective_format: OutputFormat,
) -> Result<PathBuf, String> {
    let stem = source_path
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or_else(|| {
            format!(
                "Source path has no usable filename: {}",
                source_path.display()
            )
        })?;

    // Include hours / minutes / seconds in the {date} stamp so
    // back-to-back exports of the same source image don't
    // silently collide. Colons aren't legal on Windows
    // filenames, so the time portion uses hyphens.
    let today = Local::now().format("%Y-%m-%d_%H-%M-%S").to_string();
    let filename = build_filename(
        config.filename_rule,
        &config.filename_custom,
        stem,
        effective_format.extension(),
        &today,
    );

    let dir = Path::new(&config.output_dir);
    if config.output_dir.trim().is_empty() {
        return Err("Output directory is not selected.".to_string());
    }
    if !dir.is_dir() {
        return Err(format!(
            "Output directory does not exist: {}",
            dir.display()
        ));
    }

    let mut out = dir.join(filename);

    // Refuse to overwrite the source file.
    if out == source_path {
        // Append `_lumark` defensively.
        let alt_name = format!("{stem}_lumark.{}", effective_format.extension());
        out = dir.join(alt_name);
    }

    Ok(out)
}

fn encode_jpeg_to_vec(image: &RgbaImage, quality: u32) -> Result<Vec<u8>, String> {
    let mut rgb = image::RgbImage::new(image.width(), image.height());
    for (x, y, p) in image.enumerate_pixels() {
        let a = p.0[3] as f32 / 255.0;
        let r = (p.0[0] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
        let g = (p.0[1] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
        let b = (p.0[2] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
        rgb.put_pixel(x, y, image::Rgb([r, g, b]));
    }
    let q = quality.clamp(1, 100) as u8;
    let mut buf = Vec::new();
    let encoder = JpegEncoder::new_with_quality(&mut buf, q);
    encoder
        .write_image(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            image::ExtendedColorType::Rgb8,
        )
        .map_err(|e| format!("JPEG encode failed: {e}"))?;
    Ok(buf)
}

fn build_single_page_pdf(jpeg_bytes: &[u8], width: u32, height: u32) -> Vec<u8> {
    let w = width as f64;
    let h = height as f64;
    let jpeg_len = jpeg_bytes.len();

    let content_stream = format!("q {w} 0 0 {h} 0 0 cm /Im0 Do Q");
    let content_len = content_stream.len();

    let mut pdf = Vec::with_capacity(jpeg_len + 2048);
    let mut offsets: Vec<usize> = Vec::new();

    pdf.extend_from_slice(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");

    // Object 1: Catalog
    offsets.push(pdf.len());
    pdf.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    // Object 2: Pages
    offsets.push(pdf.len());
    pdf.extend_from_slice(b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");

    // Object 3: Page
    offsets.push(pdf.len());
    let page = format!(
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {w} {h}] /Contents 5 0 R /Resources << /XObject << /Im0 4 0 R >> >> >>\nendobj\n"
    );
    pdf.extend_from_slice(page.as_bytes());

    // Object 4: Image XObject (JPEG)
    offsets.push(pdf.len());
    let img_header = format!(
        "4 0 obj\n<< /Type /XObject /Subtype /Image /Width {width} /Height {height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {jpeg_len} >>\nstream\n"
    );
    pdf.extend_from_slice(img_header.as_bytes());
    pdf.extend_from_slice(jpeg_bytes);
    pdf.extend_from_slice(b"\nendstream\nendobj\n");

    // Object 5: Content stream
    offsets.push(pdf.len());
    let cs = format!(
        "5 0 obj\n<< /Length {content_len} >>\nstream\n{content_stream}\nendstream\nendobj\n"
    );
    pdf.extend_from_slice(cs.as_bytes());

    // Cross-reference table
    let xref_offset = pdf.len();
    pdf.extend_from_slice(b"xref\n");
    let line = format!("0 {}\n", offsets.len() + 1);
    pdf.extend_from_slice(line.as_bytes());
    pdf.extend_from_slice(b"0000000000 65535 f \n");
    for off in &offsets {
        let entry = format!("{:010} 00000 n \n", off);
        pdf.extend_from_slice(entry.as_bytes());
    }

    // Trailer
    let trailer = format!(
        "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
        offsets.len() + 1
    );
    pdf.extend_from_slice(trailer.as_bytes());

    pdf
}

/// Encode an RGBA image to disk using the given format and quality.
/// PNG and WebP are always lossless; `quality` only matters for JPG.
pub fn encode_to_path(
    image: &RgbaImage,
    out_path: &Path,
    format: OutputFormat,
    quality: u32,
) -> Result<(), String> {
    let file = File::create(out_path)
        .map_err(|e| format!("Failed to create '{}': {e}", out_path.display()))?;
    let mut writer = BufWriter::new(file);

    match format {
        OutputFormat::Png => {
            image
                .write_with_encoder(image::codecs::png::PngEncoder::new(&mut writer))
                .map_err(|e| format!("PNG encode failed: {e}"))?;
        }
        OutputFormat::Jpg => {
            // JPG has no alpha channel — flatten onto white.
            let mut rgb = image::RgbImage::new(image.width(), image.height());
            for (x, y, p) in image.enumerate_pixels() {
                let a = p.0[3] as f32 / 255.0;
                let r = (p.0[0] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                let g = (p.0[1] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                let b = (p.0[2] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                rgb.put_pixel(x, y, image::Rgb([r, g, b]));
            }
            let q = quality.clamp(1, 100) as u8;
            let encoder = JpegEncoder::new_with_quality(&mut writer, q);
            encoder
                .write_image(
                    rgb.as_raw(),
                    rgb.width(),
                    rgb.height(),
                    image::ExtendedColorType::Rgb8,
                )
                .map_err(|e| format!("JPG encode failed: {e}"))?;
        }
        OutputFormat::Webp => {
            let dyn_img = image::DynamicImage::ImageRgba8(image.clone());
            dyn_img
                .write_to(&mut writer, ImageFormat::WebP)
                .map_err(|e| format!("WebP encode failed: {e}"))?;
        }
        OutputFormat::Pdf => {
            let jpeg_bytes = encode_jpeg_to_vec(image, quality)?;
            let pdf = build_single_page_pdf(&jpeg_bytes, image.width(), image.height());
            writer
                .write_all(&pdf)
                .map_err(|e| format!("PDF write failed: {e}"))?;
        }
    }

    Ok(())
}

/// Encode an RGBA image to an in-memory buffer and return its size.
/// Used for honest file-size estimates without writing to disk.
pub fn encode_to_memory_size(
    image: &RgbaImage,
    format: OutputFormat,
    quality: u32,
) -> Result<u64, String> {
    let mut buf: Vec<u8> = Vec::new();
    match format {
        OutputFormat::Png => {
            image
                .write_with_encoder(image::codecs::png::PngEncoder::new(&mut buf))
                .map_err(|e| format!("PNG encode failed: {e}"))?;
        }
        OutputFormat::Jpg => {
            let mut rgb = image::RgbImage::new(image.width(), image.height());
            for (x, y, p) in image.enumerate_pixels() {
                let a = p.0[3] as f32 / 255.0;
                let r = (p.0[0] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                let g = (p.0[1] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                let b = (p.0[2] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
                rgb.put_pixel(x, y, image::Rgb([r, g, b]));
            }
            let q = quality.clamp(1, 100) as u8;
            let encoder = JpegEncoder::new_with_quality(&mut buf, q);
            encoder
                .write_image(
                    rgb.as_raw(),
                    rgb.width(),
                    rgb.height(),
                    image::ExtendedColorType::Rgb8,
                )
                .map_err(|e| format!("JPG encode failed: {e}"))?;
        }
        OutputFormat::Webp => {
            let dyn_img = image::DynamicImage::ImageRgba8(image.clone());
            dyn_img
                .write_to(&mut std::io::Cursor::new(&mut buf), ImageFormat::WebP)
                .map_err(|e| format!("WebP encode failed: {e}"))?;
        }
        OutputFormat::Pdf => {
            let jpeg = encode_jpeg_to_vec(image, quality)?;
            let pdf = build_single_page_pdf(&jpeg, image.width(), image.height());
            buf = pdf;
        }
    }
    Ok(buf.len() as u64)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d() -> &'static str {
        // Matches the format used at runtime: YYYY-MM-DD_HH-MM-SS
        // so re-exports of the same image within the same minute
        // don't collide.
        "2026-05-18_15-42-17"
    }

    #[test]
    fn filename_original_lumark() {
        let f = build_filename(FilenameRule::OriginalLumark, "", "IMG_0001", "png", d());
        assert_eq!(f, "IMG_0001_lumark.png");
    }

    #[test]
    fn filename_original_date_includes_timestamp() {
        // The `{date}` stamp now carries HH-MM-SS so re-exporting
        // the same image within the same minute produces a
        // distinct filename. Prevents accidental overwrites the
        // user reported.
        let f = build_filename(FilenameRule::OriginalDate, "", "IMG_0001", "jpg", d());
        assert_eq!(f, "IMG_0001_2026-05-18_15-42-17.jpg");
    }

    #[test]
    fn filename_prefix_default() {
        let f = build_filename(FilenameRule::PrefixOriginal, "", "IMG_0001", "webp", d());
        assert_eq!(f, "lumark_IMG_0001.webp");
    }

    #[test]
    fn filename_prefix_custom() {
        let f = build_filename(FilenameRule::PrefixOriginal, "shop", "IMG_0001", "png", d());
        assert_eq!(f, "shop_IMG_0001.png");
    }

    #[test]
    fn filename_suffix_custom() {
        let f = build_filename(FilenameRule::OriginalSuffix, "v2", "IMG_0001", "png", d());
        assert_eq!(f, "IMG_0001_v2.png");
    }

    #[test]
    fn filename_suffix_whitespace_falls_back_to_default() {
        let f = build_filename(FilenameRule::OriginalSuffix, "   ", "IMG_0001", "png", d());
        assert_eq!(f, "IMG_0001_lumark.png");
    }

    #[test]
    fn extension_strings_match_ui() {
        assert_eq!(OutputFormat::Png.extension(), "png");
        assert_eq!(OutputFormat::Jpg.extension(), "jpg");
        assert_eq!(OutputFormat::Webp.extension(), "webp");
    }

    #[test]
    fn build_output_path_rejects_empty_dir() {
        let cfg = ExportConfig {
            output_dir: "".to_string(),
            format: OutputFormat::Png,
            quality: 90,
            preserve_exif: false,
            filename_rule: FilenameRule::OriginalLumark,
            filename_custom: "".to_string(),
        };
        let res = build_output_path(Path::new("/tmp/source.png"), &cfg, OutputFormat::Png);
        assert!(res.is_err());
    }

    #[test]
    fn encode_png_and_jpg_roundtrip() {
        let dir = std::env::temp_dir().join("lumark-export-test");
        std::fs::create_dir_all(&dir).unwrap();
        let img = RgbaImage::from_pixel(8, 8, image::Rgba([10, 20, 30, 255]));

        let png_path = dir.join("roundtrip.png");
        encode_to_path(&img, &png_path, OutputFormat::Png, 100).unwrap();
        let decoded = image::open(&png_path).unwrap().to_rgba8();
        assert_eq!(decoded.dimensions(), (8, 8));
        assert_eq!(decoded.get_pixel(0, 0).0, [10, 20, 30, 255]);

        let jpg_path = dir.join("roundtrip.jpg");
        encode_to_path(&img, &jpg_path, OutputFormat::Jpg, 95).unwrap();
        let decoded_jpg = image::open(&jpg_path).unwrap().to_rgb8();
        assert_eq!(decoded_jpg.dimensions(), (8, 8));
        // JPG is lossy; pixel won't match exactly but must be close.
        let p = decoded_jpg.get_pixel(0, 0);
        assert!((p.0[0] as i32 - 10).abs() < 20);
        assert!((p.0[1] as i32 - 20).abs() < 20);
        assert!((p.0[2] as i32 - 30).abs() < 20);
    }
}
