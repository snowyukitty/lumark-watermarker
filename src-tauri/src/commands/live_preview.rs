//! Legacy Tauri command: render a server-side preview through the
//! actual export engine.
//!
//! The B.8 editor no longer uses this path for normal live preview.
//! `src/components/editor/PreviewCanvas.tsx` decodes the cached source
//! preview into Canvas2D and calls the same engine compiled to WASM,
//! in-process, with no IPC or disk-rendered preview swap. This command
//! remains registered for future tooling that may need a cached
//! server-rendered JPG.
//!
//! ## Architecture history
//!
//! - B.7 made the live preview go through the Rust engine
//!   instead of a CSS overlay. True WYSIWYG, but unbearably
//!   laggy because every config change paid a ~200 ms decode +
//!   render + encode + fetch round-trip.
//! - B.7.1 added the CSS overlay back as a "fast approximation
//!   during interaction" hybrid. Two problems remained: the
//!   visual swap from CSS overlay to Rust render was perceptible
//!   ("變來變去"), AND the Rust render itself was still slow on
//!   settle.
//! - B.7.2 (this file's original purpose) removed the CSS overlay and
//!   makes the Rust pipeline fast enough that no hybrid is
//!   needed. One renderer = no jank. Cached decode + render at
//!   display resolution = ~60-100 ms round-trip = perceived
//!   smooth.
//! - B.8 superseded this command for the editor by moving the same
//!   engine into the webview as WASM. That is the current live-preview
//!   architecture.
//!
//! ## Optimizations
//!
//! 1. **In-memory decoded source cache.** The JPG → RGBA decode
//!    of a typical 2000-px preview takes 30–50 ms. We cache the
//!    decoded image (already resized to the requested display
//!    size) keyed by (path, mtime, target_short_edge). Capped at
//!    `SOURCE_CACHE_CAP` entries; oldest evicted when full.
//!    Eliminates the decode cost on every render after the first.
//!
//! 2. **Render at display resolution.** The source preview JPG
//!    is up to 2000 px on the longest edge, but the editor canvas
//!    typically displays ~600-1000 px. Rendering at the smaller
//!    size is 4-6× faster (RGBA pixel-level engine work scales
//!    linearly with pixel count). The watermark engine scales
//!    proportionally with the image's short edge
//!    (REFERENCE_EDGE = 1000), so the visual result is identical
//!    to rendering at full source resolution and then downscaling
//!    in the browser. Save 100+ ms per render.
//!
//! 3. **Disk-based JPG output cache.** Same as before: the
//!    cache key includes every visible-config field so any
//!    change busts the entry. Existing entries are returned
//!    without any render work — cheap (just a file-exists check
//!    + path return).
//!
//! Cache invalidation: source path + mtime guards against the
//! user editing the underlying image externally. `LIVE_PREVIEW_VERSION`
//! and `target_short_edge` are part of the key so changes to the
//! rendering pipeline or the display size both naturally bust.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat};
use serde::Deserialize;
use tauri::{AppHandle, Manager, State};

use lumark_engine::fonts::Fonts;
use lumark_engine::visible::render;
use lumark_engine::{VisibleConfig, WatermarkPosition};

/// Bumped when the rendering pipeline changes in a way that
/// should invalidate every cached preview without other key
/// fields being able to do so on their own.
const LIVE_PREVIEW_VERSION: u32 = 2;

/// We never render below this short edge — the watermark would
/// be too small to evaluate even on small displays.
const MIN_RENDER_EDGE: u32 = 400;

/// We never render above this short edge for the live preview
/// either — beyond this the per-render cost climbs but the
/// visual result is indistinguishable at typical viewing sizes.
/// The export still uses the full original resolution.
const MAX_RENDER_EDGE: u32 = 1200;

/// How many decoded source images to keep in memory. Each is at
/// most MAX_RENDER_EDGE × something bytes (≈ 4-5 MB for a
/// 1200 × 800 RGBA buffer). A cap of 12 keeps total source-cache
/// memory under ~60 MB even at the upper bound.
const SOURCE_CACHE_CAP: usize = 12;

/// Tauri-managed state: in-memory caches keyed by source path
/// + mtime + target render size.
#[derive(Default)]
pub struct LivePreviewState {
    sources: Mutex<HashMap<String, Arc<DynamicImage>>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LivePreviewRequest {
    /// Absolute path to the source image's cached preview JPG.
    /// Already inside the asset-protocol scope (`$APPCACHE/**`).
    pub preview_path: String,
    pub config: VisibleConfig,
    /// Short-edge size (in CSS pixels) the editor canvas is
    /// currently displaying. We use this to render at exactly
    /// the resolution the user will see, avoiding wasted work
    /// on pixels the browser would just downscale away.
    pub display_short_edge: u32,
}

#[tauri::command]
pub fn render_live_preview(
    app: AppHandle,
    state: State<'_, LivePreviewState>,
    request: LivePreviewRequest,
) -> Result<String, String> {
    if request.config.visible_mark_text.trim().is_empty() {
        return Ok(request.preview_path);
    }

    let source_path = Path::new(&request.preview_path);
    let source_mtime = source_mtime(source_path)?;
    let target_edge = clamp_target_edge(request.display_short_edge);

    let out_dir = live_preview_cache_dir(&app)?;
    let key = cache_key(source_path, source_mtime, target_edge, &request.config);
    let out_path = out_dir.join(format!("{key}.jpg"));

    if out_path.exists() {
        return Ok(out_path.to_string_lossy().into_owned());
    }

    let fonts = Fonts::load()?;
    let source = get_or_decode_source(&state, source_path, source_mtime, target_edge)?;
    render_to_path(&source, &request.config, &fonts, &out_path)?;
    Ok(out_path.to_string_lossy().into_owned())
}

fn clamp_target_edge(requested: u32) -> u32 {
    requested.max(MIN_RENDER_EDGE).min(MAX_RENDER_EDGE)
}

fn live_preview_cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Could not resolve app cache dir: {e}"))?;
    let dir = base.join("live-previews");
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create '{}': {e}", dir.display()))?;
    Ok(dir)
}

fn source_mtime(path: &Path) -> Result<SystemTime, String> {
    let meta = fs::metadata(path)
        .map_err(|e| format!("Could not stat source preview '{}': {e}", path.display()))?;
    meta.modified()
        .map_err(|e| format!("Could not read mtime of '{}': {e}", path.display()))
}

/// Hash of every field that should bust the rendered-JPG cache
/// on change.
fn cache_key(
    source_path: &Path,
    mtime: SystemTime,
    target_edge: u32,
    config: &VisibleConfig,
) -> String {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};

    let mut h = DefaultHasher::new();
    source_path.to_string_lossy().as_bytes().hash(&mut h);
    if let Ok(d) = mtime.duration_since(UNIX_EPOCH) {
        d.as_secs().hash(&mut h);
        d.subsec_nanos().hash(&mut h);
    }
    target_edge.hash(&mut h);
    config.visible_mark_text.hash(&mut h);
    config.font_size.hash(&mut h);
    config.color.hash(&mut h);
    config.opacity.hash(&mut h);
    config.rotation.to_bits().hash(&mut h);
    position_discriminant(config.position).hash(&mut h);
    config.margin.hash(&mut h);
    LIVE_PREVIEW_VERSION.hash(&mut h);
    format!("{:016x}", h.finish())
}

/// Hashable, deterministic representation of a `WatermarkPosition`.
/// For grid anchors only the tag byte varies; for `Custom { x, y }`
/// the f32 bits are folded in so two distinct drag positions hash
/// to distinct cache keys.
fn position_discriminant(p: WatermarkPosition) -> (u8, u32, u32) {
    use WatermarkPosition::*;
    match p {
        TopLeft => (0, 0, 0),
        TopCenter => (1, 0, 0),
        TopRight => (2, 0, 0),
        CenterLeft => (3, 0, 0),
        Center => (4, 0, 0),
        CenterRight => (5, 0, 0),
        BottomLeft => (6, 0, 0),
        BottomCenter => (7, 0, 0),
        BottomRight => (8, 0, 0),
        Custom { x, y } => (9, x.to_bits(), y.to_bits()),
    }
}

/// In-memory source-cache lookup. On miss, decodes the JPG and
/// resizes it to the target short edge before caching. The
/// returned image's short edge equals `target_edge` (or the
/// source's, whichever is smaller).
fn get_or_decode_source(
    state: &State<'_, LivePreviewState>,
    path: &Path,
    mtime: SystemTime,
    target_edge: u32,
) -> Result<Arc<DynamicImage>, String> {
    let mtime_nanos = mtime
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let key = format!("{}|{}|{}", path.display(), mtime_nanos, target_edge);

    // Fast path: cached.
    {
        let cache = state.sources.lock().unwrap();
        if let Some(img) = cache.get(&key) {
            return Ok(img.clone());
        }
    }

    // Slow path: decode + maybe resize.
    let img = image::open(path)
        .map_err(|e| format!("Could not open source preview '{}': {e}", path.display()))?;

    let resized = resize_to_short_edge(img, target_edge);
    let arc = Arc::new(resized);

    {
        let mut cache = state.sources.lock().unwrap();
        if cache.len() >= SOURCE_CACHE_CAP {
            // Simple eviction: drop one arbitrary entry. Not LRU
            // (would need an ordered map / external crate) but
            // for a session-bounded cache the difference is
            // negligible. The user is iterating on at most 1–3
            // source images at any moment.
            if let Some(k) = cache.keys().next().cloned() {
                cache.remove(&k);
            }
        }
        cache.insert(key, arc.clone());
    }

    Ok(arc)
}

fn resize_to_short_edge(img: DynamicImage, target_edge: u32) -> DynamicImage {
    let (w, h) = (img.width(), img.height());
    let short = w.min(h);
    if short <= target_edge {
        return img;
    }
    // Keep aspect ratio. The Triangle filter strikes a good
    // speed/quality balance for downscaling photos; Lanczos is
    // sharper but multi-ms more per call.
    let scale = target_edge as f32 / short as f32;
    let new_w = (w as f32 * scale).round().max(1.0) as u32;
    let new_h = (h as f32 * scale).round().max(1.0) as u32;
    img.resize_exact(new_w, new_h, FilterType::Triangle)
}

fn render_to_path(
    source: &DynamicImage,
    config: &VisibleConfig,
    fonts: &Fonts,
    out_path: &Path,
) -> Result<(), String> {
    let font = fonts.font_for(&config.visible_mark_text)?;
    let bold_font = fonts.bold_font_for(&config.visible_mark_text);

    let rendered = render(source, config, font, bold_font)?;

    // JPG can't carry alpha — flatten to RGB so the live preview
    // matches what the user would see exported to JPG.
    let rgb = DynamicImage::ImageRgba8(rendered).to_rgb8();
    rgb.save_with_format(out_path, ImageFormat::Jpeg)
        .map_err(|e| format!("Failed to write live preview '{}': {e}", out_path.display()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};

    fn dummy_config(text: &str) -> VisibleConfig {
        VisibleConfig {
            visible_mark_text: text.to_string(),
            font_size: 32,
            color: "#FFFFFF".to_string(),
            opacity: 60,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 24,
            ..Default::default()
        }
    }

    fn write_sample_jpg(path: &Path, w: u32, h: u32) {
        let img = RgbaImage::from_pixel(w, h, Rgba([200, 180, 160, 255]));
        let rgb = DynamicImage::ImageRgba8(img).to_rgb8();
        rgb.save_with_format(path, ImageFormat::Jpeg).unwrap();
    }

    #[test]
    fn clamp_respects_min_and_max() {
        assert_eq!(clamp_target_edge(0), MIN_RENDER_EDGE);
        assert_eq!(clamp_target_edge(100), MIN_RENDER_EDGE);
        assert_eq!(clamp_target_edge(800), 800);
        assert_eq!(clamp_target_edge(5000), MAX_RENDER_EDGE);
    }

    #[test]
    fn resize_downscales_above_target() {
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(2000, 1500, Rgba([0, 0, 0, 255])));
        let resized = resize_to_short_edge(img, 800);
        // Short edge becomes 800; aspect ratio preserved.
        assert_eq!(resized.height(), 800);
        assert!(resized.width() >= 1065 && resized.width() <= 1068);
    }

    #[test]
    fn resize_leaves_smaller_images_intact() {
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(300, 200, Rgba([0, 0, 0, 255])));
        let resized = resize_to_short_edge(img, 800);
        assert_eq!(resized.width(), 300);
        assert_eq!(resized.height(), 200);
    }

    #[test]
    fn cache_key_stable_for_identical_inputs() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let cfg = dummy_config("Hello");
        assert_eq!(cache_key(&p, t, 800, &cfg), cache_key(&p, t, 800, &cfg));
    }

    #[test]
    fn cache_key_changes_when_target_edge_changes() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let cfg = dummy_config("Hello");
        assert_ne!(cache_key(&p, t, 600, &cfg), cache_key(&p, t, 800, &cfg));
    }

    #[test]
    fn cache_key_changes_when_text_changes() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let a = dummy_config("Hello");
        let b = dummy_config("World");
        assert_ne!(cache_key(&p, t, 800, &a), cache_key(&p, t, 800, &b));
    }

    #[test]
    fn cache_key_changes_when_source_mtime_changes() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t1 = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let t2 = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_001);
        let cfg = dummy_config("Hello");
        assert_ne!(cache_key(&p, t1, 800, &cfg), cache_key(&p, t2, 800, &cfg));
    }

    #[test]
    fn cache_key_changes_when_source_path_changes() {
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let cfg = dummy_config("Hello");
        let a = cache_key(&PathBuf::from("/tmp/a.jpg"), t, 800, &cfg);
        let b = cache_key(&PathBuf::from("/tmp/b.jpg"), t, 800, &cfg);
        assert_ne!(a, b);
    }

    #[test]
    fn cache_key_changes_when_each_config_field_changes() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let base = dummy_config("Hello");
        let baseline = cache_key(&p, t, 800, &base);

        let mut c = base.clone();
        c.font_size = 40;
        assert_ne!(cache_key(&p, t, 800, &c), baseline, "font_size must bust");

        let mut c = base.clone();
        c.color = "#000000".into();
        assert_ne!(cache_key(&p, t, 800, &c), baseline, "color must bust");

        let mut c = base.clone();
        c.opacity = 80;
        assert_ne!(cache_key(&p, t, 800, &c), baseline, "opacity must bust");

        let mut c = base.clone();
        c.rotation = 1.0;
        assert_ne!(cache_key(&p, t, 800, &c), baseline, "rotation must bust");

        let mut c = base.clone();
        c.position = WatermarkPosition::TopLeft;
        assert_ne!(cache_key(&p, t, 800, &c), baseline, "position must bust");

        let mut c = base.clone();
        c.margin = 48;
        assert_ne!(cache_key(&p, t, 800, &c), baseline, "margin must bust");
    }

    #[test]
    fn render_to_path_writes_a_valid_jpg() {
        let dir = std::env::temp_dir().join("lumark-live-preview-test");
        std::fs::create_dir_all(&dir).unwrap();
        let src_path = dir.join("src.jpg");
        let out_path = dir.join("out.jpg");
        let _ = std::fs::remove_file(&out_path);

        write_sample_jpg(&src_path, 800, 600);

        let source = image::open(&src_path).unwrap();
        let fonts = Fonts::load().expect("inter must load");
        let cfg = dummy_config("Hello Lumark");
        render_to_path(&source, &cfg, &fonts, &out_path).expect("render must succeed");

        let decoded = image::open(&out_path).expect("output must be valid image");
        assert_eq!(decoded.width(), 800);
        assert_eq!(decoded.height(), 600);
    }
}
