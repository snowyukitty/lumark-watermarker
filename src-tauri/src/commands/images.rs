//! `load_images` Tauri command.
//!
//! Reads metadata for each file picked by the user **and** writes a
//! small thumbnail + medium preview into the app's cache directory.
//! The frontend serves those cached files via `convertFileSrc`; the
//! original file path stays out of the webview asset scope and is only
//! ever opened by the Rust export pipeline.
//!
//! Why this matters for v0.1:
//! - Tauri 2 only exposes files to the webview via the asset protocol.
//!   Scoping that protocol to arbitrary user paths would defeat the
//!   point of an isolated webview, so we generate previews in
//!   `$APPCACHE/<bundle-id>/{thumbnails,previews}` and only expose
//!   that folder.
//! - It also makes the editor fast: a 24 MP PNG never reaches the
//!   webview as a 24 MP PNG.

use std::collections::HashSet;
use std::ffi::OsStr;
use std::fs;
use std::fs::File;
use std::io::BufWriter;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::ImageEncoder;
use serde::Serialize;
use tauri::{AppHandle, Manager};

/// Largest dimension (in pixels) for the on-disk preview image. 2000 is
/// enough to look crisp on a 4K monitor but small enough to load
/// instantly even for a phone full of 100 photos.
const PREVIEW_MAX_EDGE: u32 = 2000;

/// Largest dimension for the sidebar thumbnail tile.
const THUMBNAIL_MAX_EDGE: u32 = 320;

/// Bump whenever the preview/thumbnail generation algorithm changes.
/// v2 fixes transparent PNG handling: v1 dropped alpha while writing
/// JPEGs, which often turned transparent pixels black.
const IMAGE_CACHE_VERSION: u32 = 2;

/// Image metadata returned to the frontend.
/// Uses imagePath (not imageId) per v0.1 convention.
/// No base64 image data — frontend uses convertFileSrc() for display.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageItem {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub width: u32,
    pub height: u32,
    pub status: String,
    /// Path to the small thumbnail rendered into `$APPCACHE`. Always
    /// populated unless the source could not be decoded.
    pub thumbnail_path: Option<String>,
    /// Path to the medium preview rendered into `$APPCACHE`. Always
    /// populated unless the source could not be decoded.
    pub preview_path: Option<String>,
}

/// One file the loader could not turn into an `ImageItem` — bad
/// extension, unreadable bytes, missing on disk, etc. Reported back
/// alongside the successful items so the frontend can toast a
/// summary instead of silently dropping files the user dragged in.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkippedFile {
    pub path: String,
    pub reason: String,
}

/// Return value of `load_images`. `items` is the list the editor
/// adds to the workspace; `skipped` is the list the editor should
/// surface to the user.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadImagesResult {
    pub items: Vec<ImageItem>,
    pub skipped: Vec<SkippedFile>,
}

/// Derive a stable cache key for a given source file. The key changes
/// whenever the file size or mtime changes, so editing a source on disk
/// invalidates its cached preview automatically.
fn cache_key(path: &Path, size: u64, mtime: SystemTime) -> String {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};

    let mut h = DefaultHasher::new();
    path.to_string_lossy().as_bytes().hash(&mut h);
    size.hash(&mut h);
    IMAGE_CACHE_VERSION.hash(&mut h);
    if let Ok(d) = mtime.duration_since(UNIX_EPOCH) {
        d.as_secs().hash(&mut h);
        d.subsec_nanos().hash(&mut h);
    }
    format!("{:016x}", h.finish())
}

/// Resolve `<app_cache>/thumbnails` and `<app_cache>/previews`, creating
/// them if missing.
fn cache_dirs(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Could not resolve app cache dir: {e}"))?;
    let thumbs = base.join("thumbnails");
    let previews = base.join("previews");
    fs::create_dir_all(&thumbs)
        .map_err(|e| format!("Could not create '{}': {e}", thumbs.display()))?;
    fs::create_dir_all(&previews)
        .map_err(|e| format!("Could not create '{}': {e}", previews.display()))?;
    Ok((thumbs, previews))
}

/// JPEG cannot represent transparency. Composite RGBA onto a white
/// background before encoding so transparent PNGs don't turn into
/// black rectangles after import.
fn flatten_rgba_on_white(img: &image::DynamicImage) -> image::RgbImage {
    let rgba = img.to_rgba8();
    let mut rgb = image::RgbImage::new(rgba.width(), rgba.height());
    for (x, y, p) in rgba.enumerate_pixels() {
        let a = p.0[3] as f32 / 255.0;
        let r = (p.0[0] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
        let g = (p.0[1] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
        let b = (p.0[2] as f32 * a + 255.0 * (1.0 - a)).round() as u8;
        rgb.put_pixel(x, y, image::Rgb([r, g, b]));
    }
    rgb
}

/// Resize the source image so its longest edge is at most `max_edge` and
/// write the result as JPEG quality 82 (small + fast). Returns the
/// existing file path untouched if it already exists for this cache key.
fn render_resized(
    source_img: &image::DynamicImage,
    out_path: &Path,
    max_edge: u32,
) -> Result<(), String> {
    if out_path.exists() {
        return Ok(()); // cache hit
    }

    let (w, h) = (source_img.width(), source_img.height());
    let needs_resize = w.max(h) > max_edge;

    let resized = if needs_resize {
        // Triangle filter strikes a good speed/quality balance; Lanczos
        // is noticeably sharper but multi-second on 24 MP files.
        source_img.resize(max_edge, max_edge, FilterType::Triangle)
    } else {
        source_img.clone()
    };

    // Flatten alpha onto white so the JPG preview shows transparent PNGs
    // as something sensible; the original PNG is still the export source.
    let rgb = flatten_rgba_on_white(&resized);
    let file = File::create(out_path)
        .map_err(|e| format!("Failed to create '{}': {e}", out_path.display()))?;
    let mut writer = BufWriter::new(file);
    let encoder = JpegEncoder::new_with_quality(&mut writer, 82);
    encoder
        .write_image(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            image::ExtendedColorType::Rgb8,
        )
        .map_err(|e| format!("Failed to write '{}': {e}", out_path.display()))?;
    Ok(())
}

const SUPPORTED_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "webp"];

fn is_supported_ext(path: &Path) -> bool {
    path.extension()
        .and_then(OsStr::to_str)
        .map(|e| SUPPORTED_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

/// Iterative traversal with canonical directory identity prevents junction cycles.
/// Limits bound a mistaken drop of a whole drive; unreadable entries are reported.
fn expand_paths(paths: &[String], skipped: &mut Vec<SkippedFile>) -> Vec<String> {
    let mut result = Vec::new();
    let mut seen = HashSet::new();
    let mut directories = HashSet::new();
    let mut pending: Vec<(std::path::PathBuf, bool)> =
        paths.iter().rev().map(|p| (p.into(), true)).collect();
    while let Some((path, explicit)) = pending.pop() {
        if result.len() >= 10_000 || directories.len() >= 20_000 {
            skipped.push(SkippedFile {
                path: path.to_string_lossy().into(),
                reason:
                    "Import limit reached (10000 images / 20000 folders). Import a smaller folder."
                        .into(),
            });
            break;
        }
        let canonical = match fs::canonicalize(&path) {
            Ok(p) => p,
            Err(e) => {
                skipped.push(SkippedFile {
                    path: path.to_string_lossy().into(),
                    reason: e.to_string(),
                });
                continue;
            }
        };
        if canonical.is_dir() {
            if !directories.insert(canonical.clone()) {
                continue;
            }
            match fs::read_dir(&canonical) {
                Ok(entries) => {
                    let mut children = Vec::new();
                    for entry in entries {
                        if children.len() + pending.len() >= 50_000 {
                            skipped.push(SkippedFile {
                                path: path.to_string_lossy().into(),
                                reason:
                                    "Folder entry limit reached (50000). Import a smaller folder."
                                        .into(),
                            });
                            break;
                        }
                        match entry {
                            Ok(entry) => children.push(entry.path()),
                            Err(e) => skipped.push(SkippedFile {
                                path: path.to_string_lossy().into(),
                                reason: e.to_string(),
                            }),
                        }
                    }
                    children.sort();
                    pending.extend(children.into_iter().rev().map(|p| (p, false)));
                }
                Err(e) => skipped.push(SkippedFile {
                    path: path.to_string_lossy().into(),
                    reason: e.to_string(),
                }),
            }
        } else if (explicit || is_supported_ext(&canonical)) && seen.insert(canonical) {
            result.push(path.to_string_lossy().into_owned());
        }
    }
    result
}

/// Load images from filesystem paths.
///
/// Accepts both files and directories. Directories are walked
/// recursively for supported image extensions (png, jpg, jpeg, webp).
///
/// For each path returns metadata **and** writes two cache files
/// (thumbnail + preview) under the app cache directory. The webview
/// later loads those cache files via the asset protocol; the original
/// path is only ever opened by Rust (export).
///
/// Files that can't be opened (missing, unsupported format, unreadable
/// bytes) are collected into `skipped` so the frontend can toast a
/// summary instead of silently losing files the user dragged in.
#[tauri::command]
pub fn load_images(app: AppHandle, paths: Vec<String>) -> Result<LoadImagesResult, String> {
    let (thumb_dir, preview_dir) = cache_dirs(&app)?;
    let mut items = Vec::new();
    let mut skipped = Vec::new();

    let expanded = expand_paths(&paths, &mut skipped);
    for path_str in &expanded {
        let path = Path::new(path_str);

        let meta = match fs::metadata(path) {
            Ok(m) => m,
            Err(e) => {
                let reason = format!("Could not read file metadata: {e}");
                eprintln!("Skipping '{path_str}': {reason}");
                skipped.push(SkippedFile {
                    path: path_str.clone(),
                    reason,
                });
                continue;
            }
        };

        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "unknown".to_string());
        let size = meta.len();
        let mtime = meta.modified().unwrap_or(UNIX_EPOCH);

        // Quick dimension probe first — if this fails, the file isn't a
        // supported image and we skip it cleanly.
        let (width, height) = match image::image_dimensions(path) {
            Ok(d) => d,
            Err(e) => {
                let reason = format!("Not a supported image: {e}");
                eprintln!("Skipping '{path_str}': {reason}");
                skipped.push(SkippedFile {
                    path: path_str.clone(),
                    reason,
                });
                continue;
            }
        };

        // Generate preview + thumbnail. We decode the source ONCE and
        // reuse it for both sizes — much faster than two opens.
        let key = cache_key(path, size, mtime);
        let thumb_path = thumb_dir.join(format!("{key}.jpg"));
        let preview_path = preview_dir.join(format!("{key}.jpg"));

        let mut thumbnail_path: Option<String> = None;
        let mut preview_path_out: Option<String> = None;

        if !thumb_path.exists() || !preview_path.exists() {
            match image::open(path) {
                Ok(img) => {
                    // Preview / thumbnail render failures are logged but
                    // not fatal: export re-opens the source, and the
                    // editor falls back to a placeholder for any cache
                    // miss. Don't toast — would be noisy and unhelpful.
                    if let Err(e) = render_resized(&img, &preview_path, PREVIEW_MAX_EDGE) {
                        eprintln!("Preview render failed for '{path_str}': {e}");
                    }
                    if let Err(e) = render_resized(&img, &thumb_path, THUMBNAIL_MAX_EDGE) {
                        eprintln!("Thumbnail render failed for '{path_str}': {e}");
                    }
                }
                Err(e) => {
                    let reason = format!("Decode failed: {e}");
                    eprintln!("Skipping '{path_str}': {reason}");
                    skipped.push(SkippedFile {
                        path: path_str.clone(),
                        reason,
                    });
                    continue;
                }
            }
        }

        if thumb_path.exists() {
            thumbnail_path = Some(thumb_path.to_string_lossy().into_owned());
        }
        if preview_path.exists() {
            preview_path_out = Some(preview_path.to_string_lossy().into_owned());
        }

        items.push(ImageItem {
            path: path_str.clone(),
            name,
            size,
            width,
            height,
            status: "pending".to_string(),
            thumbnail_path,
            preview_path: preview_path_out,
        });
    }

    Ok(LoadImagesResult { items, skipped })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::time::Duration;

    #[test]
    fn traversal_deduplicates_aliases_and_reports_missing_entries() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("sample.png");
        fs::write(&file, b"fixture").unwrap();
        let mut skipped = Vec::new();
        let paths = vec![
            dir.path().to_string_lossy().into_owned(),
            file.to_string_lossy().into_owned(),
            dir.path()
                .join("missing.png")
                .to_string_lossy()
                .into_owned(),
        ];
        assert_eq!(expand_paths(&paths, &mut skipped).len(), 1);
        assert_eq!(skipped.len(), 1);
    }

    #[cfg(windows)]
    #[test]
    fn traversal_terminates_on_windows_junction_cycle() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("sample.png"), b"fixture").unwrap();
        let link = dir.path().join("cycle");
        let status = std::process::Command::new("cmd")
            .args(["/d", "/c", "mklink", "/J"])
            .arg(&link)
            .arg(dir.path())
            .output()
            .unwrap();
        assert!(
            status.status.success(),
            "junction fixture failed: {}",
            String::from_utf8_lossy(&status.stderr)
        );
        let mut skipped = Vec::new();
        let result = expand_paths(&[dir.path().to_string_lossy().into_owned()], &mut skipped);
        // Remove only the junction entry, never traverse/delete its target.
        fs::remove_dir(&link).unwrap();
        assert_eq!(result.len(), 1);
        assert!(skipped.is_empty());
    }

    #[test]
    fn cache_key_is_deterministic_for_same_inputs() {
        let p = PathBuf::from("/tmp/foo.png");
        let t = UNIX_EPOCH + Duration::from_secs(1_700_000_000);
        let a = cache_key(&p, 1234, t);
        let b = cache_key(&p, 1234, t);
        assert_eq!(a, b);
        assert_eq!(a.len(), 16);
    }

    #[test]
    fn cache_key_changes_when_size_changes() {
        let p = PathBuf::from("/tmp/foo.png");
        let t = UNIX_EPOCH + Duration::from_secs(1_700_000_000);
        assert_ne!(cache_key(&p, 100, t), cache_key(&p, 200, t));
    }

    #[test]
    fn cache_key_changes_when_mtime_changes() {
        let p = PathBuf::from("/tmp/foo.png");
        let a = cache_key(&p, 100, UNIX_EPOCH + Duration::from_secs(1));
        let b = cache_key(&p, 100, UNIX_EPOCH + Duration::from_secs(2));
        assert_ne!(a, b);
    }

    #[test]
    fn cache_key_changes_when_path_changes() {
        let t = UNIX_EPOCH + Duration::from_secs(1_700_000_000);
        let a = cache_key(&PathBuf::from("/tmp/foo.png"), 100, t);
        let b = cache_key(&PathBuf::from("/tmp/bar.png"), 100, t);
        assert_ne!(a, b);
    }

    #[test]
    fn render_resized_downscales_large_image() {
        let dir = std::env::temp_dir().join("lumark-resize-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("preview.jpg");
        let _ = std::fs::remove_file(&out);

        let big = image::DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(
            3000,
            2000,
            image::Rgba([200, 100, 50, 255]),
        ));
        render_resized(&big, &out, 1000).unwrap();
        assert!(out.exists());
        let decoded = image::open(&out).unwrap();
        assert!(decoded.width() <= 1000);
        assert!(decoded.height() <= 1000);
    }

    #[test]
    fn render_resized_keeps_small_image_intact() {
        let dir = std::env::temp_dir().join("lumark-resize-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("small.jpg");
        let _ = std::fs::remove_file(&out);

        let small = image::DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(
            120,
            80,
            image::Rgba([0, 0, 0, 255]),
        ));
        render_resized(&small, &out, 1000).unwrap();
        let decoded = image::open(&out).unwrap();
        assert_eq!(decoded.width(), 120);
        assert_eq!(decoded.height(), 80);
    }

    #[test]
    fn render_resized_is_idempotent_on_existing_file() {
        let dir = std::env::temp_dir().join("lumark-resize-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("idemp.jpg");
        std::fs::write(&out, b"sentinel").unwrap(); // pretend cache hit

        let img = image::DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(
            10,
            10,
            image::Rgba([0, 0, 0, 255]),
        ));
        render_resized(&img, &out, 1000).unwrap();

        // Existing file must not have been clobbered.
        let bytes = std::fs::read(&out).unwrap();
        assert_eq!(&bytes, b"sentinel");
    }

    #[test]
    fn render_resized_flattens_transparency_to_white() {
        let dir = std::env::temp_dir().join("lumark-resize-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("transparent.jpg");
        let _ = std::fs::remove_file(&out);

        let transparent = image::DynamicImage::ImageRgba8(image::RgbaImage::from_pixel(
            40,
            40,
            image::Rgba([0, 0, 0, 0]),
        ));
        render_resized(&transparent, &out, 1000).unwrap();

        let decoded = image::open(&out).unwrap().to_rgb8();
        let p = decoded.get_pixel(20, 20).0;
        assert!(
            p[0] > 240 && p[1] > 240 && p[2] > 240,
            "transparent pixels should flatten to white, got {p:?}"
        );
    }
}
