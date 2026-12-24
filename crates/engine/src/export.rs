//! Output file handling for the visible-watermark engine.
//!
//! Splits cleanly into two concerns:
//! - **Filename rule**: deterministic, pure, easy to test.
//! - **Format encode**: PNG / JPG / WebP via the `image` crate.
//!
//! Honest defaults:
//! - WebP is **lossless-only** in this build (matches what the UI claims).
//! - EXIF preservation is **not implemented** (also matches the UI).
//! - The exporter never overwrites a source picture, nor one export of a
//!   batch with another. [`OutputPlan`] picks a free name instead.
//! - A file is written only after encoding succeeded, and every write
//!   error is reported.

use chrono::Local;
use image::codecs::{jpeg::JpegEncoder, png::PngEncoder, webp::WebPEncoder};
use image::{ExtendedColorType, ImageEncoder, RgbaImage};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::io::Write;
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

/// Start of the error for a file name that cannot be used.
pub const BAD_FILENAME: &str = "This file name cannot be used:";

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

    // The name comes from a text field. Anything that could lead out of
    // the chosen folder, or that Windows cannot store, is refused.
    let custom = match config.filename_rule {
        FilenameRule::PrefixOriginal | FilenameRule::OriginalSuffix => config.filename_custom.trim(),
        FilenameRule::OriginalLumark | FilenameRule::OriginalDate => "",
    };
    if custom.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|'])
        || custom.contains(char::is_control)
    {
        return Err(format!("{BAD_FILENAME} {custom}"));
    }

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

/// Hands out output paths for one batch so that no two exports share a
/// name and none lands on a file that already exists, be it a source, an
/// earlier export or an unrelated picture.
pub struct OutputPlan {
    taken: HashSet<PathBuf>,
}

impl OutputPlan {
    pub fn new<P: AsRef<Path>>(sources: impl IntoIterator<Item = P>) -> Self {
        OutputPlan {
            taken: sources.into_iter().map(|p| identity(p.as_ref())).collect(),
        }
    }

    /// Reserve `wanted`, or the first free "name (2)", "name (3)" ...
    pub fn claim(&mut self, wanted: PathBuf) -> PathBuf {
        let mut path = wanted.clone();
        let mut number = 2;
        while !self.taken.insert(identity(&path)) || path.symlink_metadata().is_ok() {
            let stem = wanted.file_stem().unwrap_or_default().to_string_lossy();
            let extension = wanted.extension().unwrap_or_default().to_string_lossy();
            path = wanted.with_file_name(format!("{stem} ({number}).{extension}"));
            number += 1;
        }
        path
    }
}

/// A form of `path` that is equal for every spelling of the same file.
/// Case is ignored because the Windows file system ignores it.
fn identity(path: &Path) -> PathBuf {
    let folder = path.parent().unwrap_or(Path::new(""));
    let folder = std::fs::canonicalize(folder).unwrap_or_else(|_| folder.to_path_buf());
    let full = folder.join(path.file_name().unwrap_or_default());
    PathBuf::from(full.to_string_lossy().to_lowercase())
}

/// JPG has no alpha channel, so transparent areas become white.
fn encode_jpeg(image: &RgbaImage, quality: u32, icc: Option<&[u8]>) -> Result<Vec<u8>, String> {
    let mut rgb = image::RgbImage::new(image.width(), image.height());
    for (out, p) in rgb.pixels_mut().zip(image.pixels()) {
        let a = p.0[3] as f32 / 255.0;
        for channel in 0..3 {
            out.0[channel] = (p.0[channel] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
        }
    }
    let mut buf = Vec::new();
    let mut encoder = JpegEncoder::new_with_quality(&mut buf, quality.clamp(1, 100) as u8);
    if let Some(icc) = icc {
        encoder.set_icc_profile(icc.to_vec()).map_err(|e| format!("JPG profile failed: {e}"))?;
    }
    encoder
        .write_image(rgb.as_raw(), rgb.width(), rgb.height(), ExtendedColorType::Rgb8)
        .map_err(|e| format!("JPG encode failed: {e}"))?;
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

/// Encode a picture in memory. PNG and WebP are always lossless;
/// `quality` only matters for JPG and PDF. `icc` keeps wide-gamut colours
/// intact in PNG, JPG and WebP; the PDF writer has no profile support.
pub fn encode(
    image: &RgbaImage,
    format: OutputFormat,
    quality: u32,
    icc: Option<&[u8]>,
) -> Result<Vec<u8>, String> {
    let (width, height) = image.dimensions();
    let mut buf = Vec::new();
    match format {
        OutputFormat::Png => {
            let mut encoder = PngEncoder::new(&mut buf);
            if let Some(icc) = icc {
                encoder
                    .set_icc_profile(icc.to_vec())
                    .map_err(|e| format!("PNG profile failed: {e}"))?;
            }
            encoder
                .write_image(image.as_raw(), width, height, ExtendedColorType::Rgba8)
                .map_err(|e| format!("PNG encode failed: {e}"))?;
        }
        OutputFormat::Jpg => buf = encode_jpeg(image, quality, icc)?,
        OutputFormat::Webp => {
            let mut encoder = WebPEncoder::new_lossless(&mut buf);
            if let Some(icc) = icc {
                encoder
                    .set_icc_profile(icc.to_vec())
                    .map_err(|e| format!("WebP profile failed: {e}"))?;
            }
            encoder
                .write_image(image.as_raw(), width, height, ExtendedColorType::Rgba8)
                .map_err(|e| format!("WebP encode failed: {e}"))?;
        }
        OutputFormat::Pdf => {
            buf = build_single_page_pdf(&encode_jpeg(image, quality, None)?, width, height);
        }
    }
    Ok(buf)
}

/// Encode a picture and write it to `out_path`, which must not exist yet.
/// A write that fails half way leaves no broken file behind.
pub fn encode_to_path(
    image: &RgbaImage,
    out_path: &Path,
    format: OutputFormat,
    quality: u32,
    icc: Option<&[u8]>,
) -> Result<(), String> {
    let bytes = encode(image, format, quality, icc)?;
    let failed = |e: std::io::Error| format!("Failed to write '{}': {e}", out_path.display());
    let mut file = std::fs::File::create_new(out_path).map_err(failed)?;
    file.write_all(&bytes).and_then(|()| file.flush()).map_err(|e| {
        drop(file);
        let _ = std::fs::remove_file(out_path);
        failed(e)
    })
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
    fn a_custom_name_cannot_leave_the_output_folder() {
        let dir = std::env::temp_dir();
        for (custom, allowed) in [
            ("../draft", false),
            ("..\\draft", false),
            ("C:\\x", false),
            ("a\u{7}", false),
            ("what?", false),
            ("..", true),
            ("無断転載禁止 v1.2", true),
        ] {
            for rule in [FilenameRule::PrefixOriginal, FilenameRule::OriginalSuffix] {
                let config = ExportConfig {
                    output_dir: dir.to_string_lossy().into_owned(),
                    format: OutputFormat::Png,
                    quality: 90,
                    preserve_exif: false,
                    filename_rule: rule,
                    filename_custom: custom.into(),
                };
                let path = build_output_path(Path::new("/a/photo.jpg"), &config, OutputFormat::Png);
                assert_eq!(path.is_ok(), allowed, "{custom}");
                if let Ok(path) = path {
                    assert_eq!(path.parent(), Some(dir.as_path()));
                }
            }
        }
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
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let img = RgbaImage::from_pixel(8, 8, image::Rgba([10, 20, 30, 255]));

        let png_path = dir.join("roundtrip.png");
        encode_to_path(&img, &png_path, OutputFormat::Png, 100, None).unwrap();
        let decoded = image::open(&png_path).unwrap().to_rgba8();
        assert_eq!(decoded.dimensions(), (8, 8));
        assert_eq!(decoded.get_pixel(0, 0).0, [10, 20, 30, 255]);

        let jpg_path = dir.join("roundtrip.jpg");
        encode_to_path(&img, &jpg_path, OutputFormat::Jpg, 95, None).unwrap();
        let again = encode_to_path(&img, &jpg_path, OutputFormat::Jpg, 95, None);
        assert!(again.is_err(), "an existing file is never replaced");
        let decoded_jpg = image::open(&jpg_path).unwrap().to_rgb8();
        assert_eq!(decoded_jpg.dimensions(), (8, 8));
        // JPG is lossy; pixel won't match exactly but must be close.
        let p = decoded_jpg.get_pixel(0, 0);
        assert!((p.0[0] as i32 - 10).abs() < 20);
        assert!((p.0[1] as i32 - 20).abs() < 20);
        assert!((p.0[2] as i32 - 30).abs() < 20);
    }

    #[test]
    fn a_batch_never_overwrites_a_source_or_itself() {
        let dir = std::env::temp_dir().join("lumark-plan-test");
        std::fs::create_dir_all(&dir).unwrap();
        // `a_lumark.png` is a picture in the batch, not an older export.
        let mut plan = OutputPlan::new([dir.join("a.png"), dir.join("A_lumark.png")]);
        let wanted = dir.join("a_lumark.png");
        assert_eq!(plan.claim(wanted.clone()), dir.join("a_lumark (2).png"));
        // Same file name from another folder.
        assert_eq!(plan.claim(wanted), dir.join("a_lumark (3).png"));
        assert_eq!(plan.claim(dir.join("b_lumark.png")), dir.join("b_lumark.png"));
    }

    #[test]
    fn colour_profiles_survive_every_image_format() {
        use image::{ImageDecoder, ImageReader};
        let icc: Vec<u8> = (0..200).map(|i| i as u8).collect();
        let img = RgbaImage::from_pixel(8, 8, image::Rgba([10, 20, 30, 255]));
        for format in [OutputFormat::Png, OutputFormat::Jpg, OutputFormat::Webp] {
            let bytes = encode(&img, format, 90, Some(&icc)).unwrap();
            let mut decoder = ImageReader::new(std::io::Cursor::new(bytes))
                .with_guessed_format()
                .unwrap()
                .into_decoder()
                .unwrap();
            assert_eq!(decoder.icc_profile().unwrap(), Some(icc.clone()), "{format:?}");
        }
    }

    #[test]
    fn a_failed_write_is_reported() {
        let missing = std::env::temp_dir().join("lumark-no-such-folder").join("x.png");
        let err = encode_to_path(&RgbaImage::new(2, 2), &missing, OutputFormat::Png, 90, None);
        assert!(err.unwrap_err().contains("Failed to write"));
    }
}
