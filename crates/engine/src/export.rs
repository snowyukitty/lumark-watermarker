//! Output file handling for the visible-watermark engine.
//!
//! Splits cleanly into two concerns:
//! - **Filename rule**: deterministic, pure, easy to test.
//! - **Format encode**: PNG / JPG / WebP via the `image` crate.
//!
//! Honest defaults:
//! - WebP is **lossless-only** in this build (matches what the UI claims).
//! - EXIF preservation is **not implemented** (also matches the UI).
//! - Encoding writes a temporary file, flushes and syncs it, then finalizes
//!   without replacing an existing path. Collisions receive numbered names.

use chrono::Local;
use image::{codecs::jpeg::JpegEncoder, ImageEncoder, ImageFormat, RgbaImage};
use serde::{Deserialize, Serialize};
use std::io::{BufWriter, Seek, Write};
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
    if matches!(
        config.filename_rule,
        FilenameRule::PrefixOriginal | FilenameRule::OriginalSuffix
    ) && !config.filename_custom.trim().is_empty()
    {
        validate_filename_component(config.filename_custom.trim())?;
    }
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
    validate_filename_component(&filename)?;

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

/// Apply Windows filename rules on every platform so profiles remain portable.
pub fn validate_filename_component(name: &str) -> Result<(), String> {
    let base = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ["COM", "LPT"].iter().any(|prefix| {
            base.strip_prefix(prefix).is_some_and(|tail| {
                matches!(
                    tail,
                    "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                )
            })
        });
    if name.is_empty()
        || name == "."
        || name == ".."
        || reserved
        || name.ends_with(['.', ' '])
        || name.encode_utf16().count() > 240
        || name
            .chars()
            .any(|c| c.is_control() || "<>:\"/\\|?*".contains(c))
    {
        return Err("Invalid filename: use a short filename without separators, reserved names, or special characters.".into());
    }
    Ok(())
}

fn numbered_path(path: &Path, index: u32) -> PathBuf {
    if index == 0 {
        return path.to_owned();
    }
    let stem = path.file_stem().unwrap_or_default().to_string_lossy();
    let ext = path.extension().unwrap_or_default().to_string_lossy();
    path.with_file_name(format!("{stem} ({index}).{ext}"))
}

/// Encode privately, flush and sync, then publish without replacing any path.
/// Existing files, source aliases, directories, and links are never opened for writing.
fn write_new_output(
    out_path: &Path,
    encode: impl FnOnce(&mut BufWriter<&mut std::fs::File>) -> Result<(), String>,
) -> Result<PathBuf, String> {
    let dir = out_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let mut temp = tempfile::Builder::new()
        .prefix(".lumark-")
        .suffix(".tmp")
        .tempfile_in(dir)
        .map_err(|e| format!("Cannot create output temporary file: {e}"))?;
    write_and_flush(temp.as_file_mut(), encode)?;
    temp.as_file()
        .sync_all()
        .map_err(|e| format!("Output sync failed: {e}"))?;
    for index in 0..10_000 {
        let candidate = numbered_path(out_path, index);
        match temp.persist_noclobber(&candidate) {
            Ok(_) => return Ok(candidate),
            Err(error) => {
                // Some platforms report directories/links as PermissionDenied.
                // The metadata probe only chooses whether to retry; no-clobber
                // persistence, never this probe, enforces non-overwrite safety.
                let occupied = error.error.kind() == std::io::ErrorKind::AlreadyExists
                    || std::fs::symlink_metadata(&candidate).is_ok();
                if !occupied {
                    return Err(format!("Cannot finalize output: {}", error.error));
                }
                temp = error.file;
            }
        }
    }
    Err("Too many output filename collisions (10000). Choose another destination.".into())
}

/// Advisory names for UI preflight. Publication still enforces no-clobber later.
pub fn suggest_output_path(
    path: &Path,
    reserved: &mut std::collections::HashSet<String>,
) -> Result<PathBuf, String> {
    for index in 0..10_000 {
        let candidate = numbered_path(path, index);
        let key = candidate.to_string_lossy().to_lowercase();
        if !reserved.contains(&key)
            && std::fs::symlink_metadata(&candidate)
                .is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound)
        {
            reserved.insert(key);
            return Ok(candidate);
        }
    }
    Err("Cannot propose an available output filename.".into())
}

fn write_and_flush<W: Write>(
    writer: W,
    encode: impl FnOnce(&mut BufWriter<W>) -> Result<(), String>,
) -> Result<(), String> {
    let mut writer = BufWriter::new(writer);
    encode(&mut writer)?;
    writer
        .flush()
        .map_err(|e| format!("Output flush failed: {e}"))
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
) -> Result<PathBuf, String> {
    write_new_output(out_path, |writer| {
        encode_to_writer(image, writer, format, quality)
    })
}

fn encode_to_writer<W: Write + Seek>(
    image: &RgbaImage,
    mut writer: W,
    format: OutputFormat,
    quality: u32,
) -> Result<(), String> {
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
    let mut buffer = std::io::Cursor::new(Vec::new());
    encode_to_writer(image, &mut buffer, format, quality)?;
    Ok(buffer.into_inner().len() as u64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn output_collisions_keep_both_and_preserve_source_aliases() {
        let dir = tempfile::tempdir().unwrap();
        let source = dir.path().join("source.png");
        let target = dir.path().join("result.png");
        std::fs::write(&source, b"original").unwrap();
        std::fs::hard_link(&source, &target).unwrap();
        let image = RgbaImage::from_pixel(8, 8, image::Rgba([10, 20, 30, 255]));
        let first = encode_to_path(&image, &target, OutputFormat::Png, 90).unwrap();
        let second = encode_to_path(&image, &target, OutputFormat::Png, 90).unwrap();
        assert_eq!(first.file_name().unwrap(), "result (1).png");
        assert_eq!(second.file_name().unwrap(), "result (2).png");
        assert_eq!(std::fs::read(source).unwrap(), b"original");
        assert_eq!(std::fs::read(target).unwrap(), b"original");
        assert_eq!(image::open(first).unwrap().to_rgba8(), image);
        assert_eq!(image::open(second).unwrap().to_rgba8(), image);
    }

    #[test]
    fn concurrent_exports_never_replace_each_other() {
        let dir = tempfile::tempdir().unwrap();
        let barrier = std::sync::Arc::new(std::sync::Barrier::new(4));
        let threads: Vec<_> = (0..4)
            .map(|n| {
                let target = dir.path().join("photo.png");
                let barrier = barrier.clone();
                std::thread::spawn(move || {
                    let image = RgbaImage::from_pixel(8, 8, image::Rgba([n, 0, 0, 255]));
                    barrier.wait();
                    let path = encode_to_path(&image, &target, OutputFormat::Png, 90).unwrap();
                    (path, image)
                })
            })
            .collect();
        let mut paths = std::collections::HashSet::new();
        for thread in threads {
            let (path, image) = thread.join().unwrap();
            assert_eq!(image::open(&path).unwrap().to_rgba8(), image);
            assert!(paths.insert(path));
        }
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 4);
    }

    #[test]
    fn encoding_failure_leaves_no_partial_output_or_temp_file() {
        let dir = tempfile::tempdir().unwrap();
        let result = write_new_output(&dir.path().join("result.png"), |writer| {
            writer.write_all(b"partial bytes").unwrap();
            Err("Injected encoder failure".into())
        });
        assert!(result.unwrap_err().contains("Injected"));
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[test]
    fn buffered_write_failure_cannot_be_reported_as_success() {
        struct FailingDisk;
        impl Write for FailingDisk {
            fn write(&mut self, _: &[u8]) -> std::io::Result<usize> {
                Err(std::io::Error::other("injected disk full"))
            }
            fn flush(&mut self) -> std::io::Result<()> {
                Ok(())
            }
        }
        let result = write_and_flush(FailingDisk, |writer| {
            writer.write_all(b"buffered successfully").unwrap();
            Ok(())
        });
        assert!(result.unwrap_err().contains("injected disk full"));
    }

    #[test]
    fn finalization_failure_removes_owned_temp() {
        let dir = tempfile::tempdir().unwrap();
        let result = write_new_output(&dir.path().join("missing").join("result.png"), |_| Ok(()));
        assert!(result.is_err());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
        // A filename exceeding the filesystem limit fails after temporary creation.
        let result = write_new_output(&dir.path().join("x".repeat(300)), |_| Ok(()));
        assert!(result.is_err());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[cfg(windows)]
    #[test]
    fn case_and_directory_aliases_do_not_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join("photo.png"), b"source").unwrap();
        let image = RgbaImage::from_pixel(4, 4, image::Rgba([0, 0, 0, 255]));
        let path = encode_to_path(
            &image,
            &dir.path().join(".").join("PHOTO.PNG"),
            OutputFormat::Png,
            90,
        )
        .unwrap();
        assert_ne!(path.file_name().unwrap(), "PHOTO.PNG");
        assert_eq!(
            std::fs::read(dir.path().join("photo.png")).unwrap(),
            b"source"
        );
    }

    #[test]
    fn filenames_cannot_escape_destination_or_use_windows_devices() {
        for name in [
            "../escape",
            "..\\escape",
            "/tmp/x",
            "C:\\x",
            "NUL",
            "CON.txt",
            "COM1",
            "LPT²",
            "a:b",
            "trailing.",
            "bad\nname",
        ] {
            assert!(validate_filename_component(name).is_err(), "{name}");
        }
        for name in ["Client A", "作品", "photo_lumark.png", "revision.2"] {
            assert!(validate_filename_component(name).is_ok(), "{name}");
        }
    }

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

        let png_path =
            encode_to_path(&img, &dir.join("roundtrip.png"), OutputFormat::Png, 100).unwrap();
        let decoded = image::open(&png_path).unwrap().to_rgba8();
        assert_eq!(decoded.dimensions(), (8, 8));
        assert_eq!(decoded.get_pixel(0, 0).0, [10, 20, 30, 255]);

        let jpg_path =
            encode_to_path(&img, &dir.join("roundtrip.jpg"), OutputFormat::Jpg, 95).unwrap();
        let decoded_jpg = image::open(&jpg_path).unwrap().to_rgb8();
        assert_eq!(decoded_jpg.dimensions(), (8, 8));
        // JPG is lossy; pixel won't match exactly but must be close.
        let p = decoded_jpg.get_pixel(0, 0);
        assert!((p.0[0] as i32 - 10).abs() < 20);
        assert!((p.0[1] as i32 - 20).abs() < 20);
        assert!((p.0[2] as i32 - 30).abs() < 20);
    }
}
