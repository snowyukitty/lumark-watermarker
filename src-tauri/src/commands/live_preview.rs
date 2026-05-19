//! Tauri command: render the live editor preview through the
//! actual export engine.
//!
//! ## Why this exists
//!
//! Lumark v0.1 originally used a CSS overlay in
//! `PreviewCanvas.tsx` to draw the watermark on top of the cached
//! preview JPG. That approach can never be truly WYSIWYG with the
//! Rust export — CSS uses the browser's Skia rasterizer, the
//! export uses `ab_glyph` + `imageproc`. Different rasterizers
//! mean different antialiasing, different subpixel positioning,
//! different glyph hinting. Even with perfect property-by-property
//! parity (see `docs/wysiwyg-contract.md`), subtle differences
//! remain.
//!
//! This command removes the entire class of CSS-vs-Rust drift by
//! making the live preview go through **the same code path as the
//! export**. The preview the user sees while editing IS the engine
//! output, just rendered against the smaller cached preview JPG
//! instead of the full-resolution original.
//!
//! Performance: rendering a 1254 × 1254 preview JPG with text
//! takes ~50-100 ms. Combined with a 300 ms debounce in the
//! frontend, the user sees their edits reflected in ~400 ms after
//! settling on a slider value. Lightroom and PhotoBulk do the
//! same thing the same way.
//!
//! Cached at `$APPCACHE/com.lumark.app/live-previews/<hash>.jpg`.
//! The hash mixes the source preview path, its mtime, and every
//! visible-config field. Editing the source image on disk changes
//! the mtime → cache key changes automatically. Editing the
//! watermark config changes the hash → cache key changes
//! automatically.
//!
//! Empty watermark text short-circuits: we return the source
//! preview path directly, no re-render, no new cache entry. The
//! webview shows the original cached preview unchanged.

use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use image::{DynamicImage, ImageFormat};
use serde::Deserialize;
use tauri::{AppHandle, Manager};

use crate::engine::fonts::Fonts;
use crate::engine::visible::render;
use crate::engine::{VisibleConfig, WatermarkPosition};

/// Bump when the rendering pipeline changes in a way that should
/// invalidate every cached live preview without code changes
/// elsewhere being able to do so.
const LIVE_PREVIEW_VERSION: u32 = 1;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LivePreviewRequest {
    /// Absolute path to the source image's cached preview JPG —
    /// what the webview was already showing. Already inside the
    /// asset-protocol scope (`$APPCACHE/**`), so no scope changes
    /// are needed. This is NOT the original full-resolution path.
    pub preview_path: String,
    pub config: VisibleConfig,
}

/// Render the live preview and return the path to the cached
/// JPG. Returns an error (with a human-readable reason) when the
/// render cannot be produced — most commonly because the text
/// contains CJK characters and no CJK font is installed.
///
/// Empty watermark text: returns `preview_path` unchanged. No
/// render, no cache entry. The watermark is invisible (zero
/// strokes), so the source preview already shows what the export
/// would produce.
#[tauri::command]
pub fn render_live_preview(
    app: AppHandle,
    request: LivePreviewRequest,
) -> Result<String, String> {
    if request.config.visible_mark_text.trim().is_empty() {
        return Ok(request.preview_path);
    }

    let source_path = Path::new(&request.preview_path);
    let source_mtime = source_mtime(source_path)?;

    let out_dir = live_preview_cache_dir(&app)?;
    let key = cache_key(source_path, source_mtime, &request.config);
    let out_path = out_dir.join(format!("{key}.jpg"));

    if out_path.exists() {
        return Ok(out_path.to_string_lossy().into_owned());
    }

    let fonts = Fonts::load()?;
    render_to_path(source_path, &request.config, &fonts, &out_path)?;
    Ok(out_path.to_string_lossy().into_owned())
}

fn live_preview_cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Could not resolve app cache dir: {e}"))?;
    let dir = base.join("live-previews");
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Could not create '{}': {e}", dir.display()))?;
    Ok(dir)
}

fn source_mtime(path: &Path) -> Result<SystemTime, String> {
    let meta = fs::metadata(path).map_err(|e| {
        format!(
            "Could not stat source preview '{}': {e}",
            path.display()
        )
    })?;
    meta.modified()
        .map_err(|e| format!("Could not read mtime of '{}': {e}", path.display()))
}

fn cache_key(source_path: &Path, mtime: SystemTime, config: &VisibleConfig) -> String {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};

    let mut h = DefaultHasher::new();
    source_path.to_string_lossy().as_bytes().hash(&mut h);
    if let Ok(d) = mtime.duration_since(UNIX_EPOCH) {
        d.as_secs().hash(&mut h);
        d.subsec_nanos().hash(&mut h);
    }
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

fn position_discriminant(p: WatermarkPosition) -> u8 {
    use WatermarkPosition::*;
    match p {
        TopLeft => 0,
        TopCenter => 1,
        TopRight => 2,
        CenterLeft => 3,
        Center => 4,
        CenterRight => 5,
        BottomLeft => 6,
        BottomCenter => 7,
        BottomRight => 8,
    }
}

fn render_to_path(
    source_path: &Path,
    config: &VisibleConfig,
    fonts: &Fonts,
    out_path: &Path,
) -> Result<(), String> {
    let font = fonts.font_for(&config.visible_mark_text)?;
    let bold_font = fonts.bold_font_for(&config.visible_mark_text);

    let source = image::open(source_path).map_err(|e| {
        format!(
            "Could not open source preview '{}': {e}",
            source_path.display()
        )
    })?;

    let rendered = render(&source, config, font, bold_font)?;

    // JPG can't carry alpha — flatten to RGB so the live preview
    // matches what the user would see exported to JPG.
    let rgb = DynamicImage::ImageRgba8(rendered).to_rgb8();
    rgb.save_with_format(out_path, ImageFormat::Jpeg).map_err(|e| {
        format!(
            "Failed to write live preview '{}': {e}",
            out_path.display()
        )
    })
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
        }
    }

    fn write_sample_jpg(path: &Path, w: u32, h: u32) {
        let img = RgbaImage::from_pixel(w, h, Rgba([200, 180, 160, 255]));
        let rgb = DynamicImage::ImageRgba8(img).to_rgb8();
        rgb.save_with_format(path, ImageFormat::Jpeg).unwrap();
    }

    #[test]
    fn cache_key_stable_for_identical_inputs() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let cfg = dummy_config("Hello");
        assert_eq!(cache_key(&p, t, &cfg), cache_key(&p, t, &cfg));
    }

    #[test]
    fn cache_key_changes_when_text_changes() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let a = dummy_config("Hello");
        let b = dummy_config("World");
        assert_ne!(cache_key(&p, t, &a), cache_key(&p, t, &b));
    }

    #[test]
    fn cache_key_changes_when_source_mtime_changes() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t1 = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let t2 = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_001);
        let cfg = dummy_config("Hello");
        assert_ne!(cache_key(&p, t1, &cfg), cache_key(&p, t2, &cfg));
    }

    #[test]
    fn cache_key_changes_when_source_path_changes() {
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let cfg = dummy_config("Hello");
        let a = cache_key(&PathBuf::from("/tmp/a.jpg"), t, &cfg);
        let b = cache_key(&PathBuf::from("/tmp/b.jpg"), t, &cfg);
        assert_ne!(a, b);
    }

    #[test]
    fn cache_key_changes_when_each_config_field_changes() {
        let p = PathBuf::from("/tmp/preview.jpg");
        let t = UNIX_EPOCH + std::time::Duration::from_secs(1_700_000_000);
        let base = dummy_config("Hello");
        let baseline = cache_key(&p, t, &base);

        let mut c = base.clone();
        c.font_size = 40;
        assert_ne!(cache_key(&p, t, &c), baseline, "font_size must affect key");

        let mut c = base.clone();
        c.color = "#000000".into();
        assert_ne!(cache_key(&p, t, &c), baseline, "color must affect key");

        let mut c = base.clone();
        c.opacity = 80;
        assert_ne!(cache_key(&p, t, &c), baseline, "opacity must affect key");

        let mut c = base.clone();
        c.rotation = 1.0;
        assert_ne!(cache_key(&p, t, &c), baseline, "rotation must affect key");

        let mut c = base.clone();
        c.position = WatermarkPosition::TopLeft;
        assert_ne!(cache_key(&p, t, &c), baseline, "position must affect key");

        let mut c = base.clone();
        c.margin = 48;
        assert_ne!(cache_key(&p, t, &c), baseline, "margin must affect key");
    }

    #[test]
    fn render_to_path_writes_a_valid_jpg_of_expected_dimensions() {
        let dir = std::env::temp_dir().join("lumark-live-preview-test");
        std::fs::create_dir_all(&dir).unwrap();
        let src = dir.join("src.jpg");
        let out = dir.join("out.jpg");
        let _ = std::fs::remove_file(&out);

        write_sample_jpg(&src, 800, 600);

        let fonts = Fonts::load().expect("inter must load");
        let cfg = dummy_config("Hello Lumark");
        render_to_path(&src, &cfg, &fonts, &out).expect("render must succeed");

        let decoded = image::open(&out).expect("output must be valid image");
        // Render preserves source dimensions — engine returns
        // `source.to_rgba8()` size; JPG roundtrip rounds nothing.
        assert_eq!(decoded.width(), 800);
        assert_eq!(decoded.height(), 600);
    }

    #[test]
    fn render_to_path_with_cjk_uses_bundled_font() {
        let dir = std::env::temp_dir().join("lumark-live-preview-test");
        std::fs::create_dir_all(&dir).unwrap();
        let src = dir.join("src-cjk.jpg");
        let out = dir.join("out-cjk.jpg");
        let _ = std::fs::remove_file(&out);

        write_sample_jpg(&src, 800, 600);

        let fonts = Fonts::load().expect("inter must load");
        if fonts.cjk.is_none() {
            eprintln!("skipping CJK live-preview test: bundled CJK font not found");
            return;
        }

        let cfg = dummy_config("僅供 預覽 使用");
        render_to_path(&src, &cfg, &fonts, &out).expect("CJK render must succeed");
        assert!(out.exists());
    }
}
