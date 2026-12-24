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
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use image::imageops::FilterType;
use image::DynamicImage;
use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager};

use lumark_engine::batch::worker_count;
use lumark_engine::export::{encode, OutputFormat};
use lumark_engine::{source, ToneMap};

/// Largest dimension (in pixels) for the on-disk preview image. 2000 is
/// enough to look crisp on a 4K monitor but small enough to load
/// instantly even for a phone full of 100 photos.
const PREVIEW_MAX_EDGE: u32 = 2000;

/// Largest dimension for the sidebar thumbnail tile.
const THUMBNAIL_MAX_EDGE: u32 = 320;

/// Bump whenever the preview/thumbnail generation algorithm changes.
/// v2 fixes transparent PNG handling: v1 dropped alpha while writing
/// JPEGs, which often turned transparent pixels black. v3 turns photos
/// upright, keeps their colour profile and adds the tone map.
const IMAGE_CACHE_VERSION: u32 = 3;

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
    /// Brightness grid of the original (see `lumark_engine::tone`). The
    /// preview hands it back to the engine so that automatic ink makes
    /// the same choice as the export.
    pub tone_map: Vec<u8>,
}

/// Sent after each file so a large import can show "12 / 80".
#[derive(Debug, Clone, Serialize)]
pub struct LoadProgress {
    pub current: usize,
    pub total: usize,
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

/// Write `bytes` so that a reader never sees half a file, even if the
/// app is closed in the middle.
fn write_whole(path: &Path, bytes: &[u8]) -> Result<(), String> {
    // Two imports may be working on the same picture, so each write needs
    // a file of its own.
    static WRITES: AtomicUsize = AtomicUsize::new(0);
    let mut partial = path.as_os_str().to_owned();
    let number = WRITES.fetch_add(1, Ordering::Relaxed);
    partial.push(format!(".{}-{number}.partial", std::process::id()));
    fs::write(&partial, bytes)
        .and_then(|()| fs::rename(&partial, path))
        .inspect_err(|_| drop(fs::remove_file(&partial)))
        .map_err(|e| format!("Failed to write '{}': {e}", path.display()))
}

/// Shrink the picture so its longest edge is at most `max_edge` and
/// write it as JPEG quality 82 (small and fast). Transparent areas
/// become white. A file that already exists for this cache key is kept.
fn render_resized(
    source_img: &DynamicImage,
    icc: Option<&[u8]>,
    out_path: &Path,
    max_edge: u32,
) -> Result<(), String> {
    if out_path.exists() {
        return Ok(()); // cache hit
    }
    let rgba = if source_img.width().max(source_img.height()) > max_edge {
        // Triangle filter strikes a good speed/quality balance; Lanczos
        // is noticeably sharper but multi-second on 24 MP files.
        source_img.resize(max_edge, max_edge, FilterType::Triangle).into_rgba8()
    } else {
        source_img.to_rgba8()
    };
    write_whole(out_path, &encode(&rgba, OutputFormat::Jpg, 82, icc)?)
}

const SUPPORTED_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "webp"];

fn is_supported_ext(path: &Path) -> bool {
    path.extension()
        .and_then(OsStr::to_str)
        .map(|e| SUPPORTED_EXTENSIONS.contains(&e.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn walk_directory(dir: &Path, out: &mut Vec<String>, seen: &mut HashSet<String>) {
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            walk_directory(&path, out, seen);
        } else if is_supported_ext(&path) {
            let s = path.to_string_lossy().into_owned();
            if seen.insert(s.clone()) {
                out.push(s);
            }
        }
    }
}

/// Expand input paths: directories become their recursive image children;
/// plain files pass through unchanged.
fn expand_paths(paths: &[String]) -> Vec<String> {
    let mut result = Vec::new();
    let mut seen = HashSet::new();
    for p in paths {
        let path = Path::new(p);
        if path.is_dir() {
            walk_directory(path, &mut result, &mut seen);
        } else if seen.insert(p.clone()) {
            result.push(p.clone());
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
///
/// Runs off the main thread and works on several files at once, so the
/// window stays responsive while a folder of photos comes in.
#[tauri::command(async)]
pub fn load_images(
    app: AppHandle,
    paths: Vec<String>,
    on_progress: Channel<LoadProgress>,
) -> Result<LoadImagesResult, String> {
    let (thumb_dir, preview_dir) = cache_dirs(&app)?;
    Ok(load_all(&expand_paths(&paths), &thumb_dir, &preview_dir, |progress| {
        let _ = on_progress.send(progress);
    }))
}

fn load_all(
    paths: &[String],
    thumb_dir: &Path,
    preview_dir: &Path,
    report: impl Fn(LoadProgress) + Sync,
) -> LoadImagesResult {
    let next = AtomicUsize::new(0);
    // Held while reporting, so the numbers arrive in order.
    let done = Mutex::new(0);
    let loaded = Mutex::new(Vec::with_capacity(paths.len()));
    std::thread::scope(|scope| {
        for _ in 0..worker_count(paths.iter().map(Path::new)) {
            scope.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                let Some(path) = paths.get(i) else { break };
                let result = std::panic::catch_unwind(|| load_one(path, thumb_dir, preview_dir))
                    .unwrap_or_else(|_| Err("Internal error while decoding".into()));
                loaded.lock().unwrap().push((i, result));
                let mut done = done.lock().unwrap();
                *done += 1;
                report(LoadProgress { current: *done, total: paths.len() });
            });
        }
    });

    let mut loaded = loaded.into_inner().unwrap();
    loaded.sort_by_key(|(i, _)| *i);
    let mut result = LoadImagesResult { items: Vec::new(), skipped: Vec::new() };
    for (i, outcome) in loaded {
        match outcome {
            Ok(item) => result.items.push(item),
            Err(reason) => {
                eprintln!("Skipping '{}': {reason}", paths[i]);
                result.skipped.push(SkippedFile { path: paths[i].clone(), reason });
            }
        }
    }
    result
}

fn load_one(path_str: &str, thumb_dir: &Path, preview_dir: &Path) -> Result<ImageItem, String> {
    let path = Path::new(path_str);
    let meta = fs::metadata(path).map_err(|e| format!("Could not read file metadata: {e}"))?;
    let (width, height) =
        source::dimensions(path).map_err(|e| format!("Not a supported image: {e}"))?;

    let key = cache_key(path, meta.len(), meta.modified().unwrap_or(UNIX_EPOCH));
    let thumb_path = thumb_dir.join(format!("{key}.jpg"));
    let preview_path = preview_dir.join(format!("{key}.jpg"));
    let tone_path = preview_dir.join(format!("{key}.tone"));

    let cached_tone = fs::read(&tone_path)
        .ok()
        .filter(|bytes| ToneMap::from_bytes(bytes).is_ok());
    let tone_map = match cached_tone {
        Some(bytes) if thumb_path.exists() && preview_path.exists() => bytes,
        _ => {
            // Decode once and derive everything from it.
            let source = source::open(path).map_err(|e| format!("Decode failed: {e}"))?;
            let icc = source.icc.as_deref();
            // A failed cache write is logged, not fatal: export reads the
            // source again, and the editor shows a placeholder.
            for (out, edge) in [(&preview_path, PREVIEW_MAX_EDGE), (&thumb_path, THUMBNAIL_MAX_EDGE)] {
                if let Err(e) = render_resized(&source.image, icc, out, edge) {
                    eprintln!("Preview render failed for '{path_str}': {e}");
                }
            }
            let bytes = ToneMap::from_image(&source.image.into_rgba8()).to_bytes();
            if let Err(e) = write_whole(&tone_path, &bytes) {
                eprintln!("{e}");
            }
            bytes
        }
    };

    let existing = |path: &Path| path.exists().then(|| path.to_string_lossy().into_owned());
    Ok(ImageItem {
        path: path_str.to_string(),
        name: path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "unknown".to_string()),
        size: meta.len(),
        width,
        height,
        status: "pending".to_string(),
        thumbnail_path: existing(&thumb_path),
        preview_path: existing(&preview_path),
        tone_map,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::time::Duration;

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
        render_resized(&big, None, &out, 1000).unwrap();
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
        render_resized(&small, None, &out, 1000).unwrap();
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
        render_resized(&img, None, &out, 1000).unwrap();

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
        render_resized(&transparent, None, &out, 1000).unwrap();

        let decoded = image::open(&out).unwrap().to_rgb8();
        let p = decoded.get_pixel(20, 20).0;
        assert!(
            p[0] > 240 && p[1] > 240 && p[2] > 240,
            "transparent pixels should flatten to white, got {p:?}"
        );
    }

    #[test]
    fn loading_keeps_order_reports_progress_and_skips_broken_files() {
        let dir = std::env::temp_dir().join("lumark-load-test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let mut paths = Vec::new();
        for i in 0..6u8 {
            let path = dir.join(format!("{i}.png"));
            image::RgbaImage::from_pixel(60 + i as u32, 40, image::Rgba([i * 40, 0, 0, 255]))
                .save(&path)
                .unwrap();
            paths.push(path.to_string_lossy().into_owned());
        }
        let broken = dir.join("broken.png");
        fs::write(&broken, b"not a picture").unwrap();
        paths.insert(2, broken.to_string_lossy().into_owned());

        let seen = Mutex::new(Vec::new());
        let first = load_all(&paths, &dir, &dir, |p| seen.lock().unwrap().push(p.current));
        let widths: Vec<u32> = first.items.iter().map(|item| item.width).collect();
        assert_eq!(widths, [60, 61, 62, 63, 64, 65]);
        assert_eq!(first.skipped.len(), 1);
        assert_eq!(first.skipped[0].path, paths[2]);
        let seen = seen.into_inner().unwrap();
        assert_eq!(seen, [1, 2, 3, 4, 5, 6, 7]);

        // The second load is served from the cache, tone map included.
        let again = load_all(&paths, &dir, &dir, |_| {});
        assert_eq!(again.items[3].tone_map, first.items[3].tone_map);
        assert!(ToneMap::from_bytes(&again.items[3].tone_map).is_ok());
    }
}
