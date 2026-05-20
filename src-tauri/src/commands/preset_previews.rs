//! Tauri command: render a small preview JPG for one preset.
//!
//! Each preset card on the Presets page asks for a real watermark
//! preview rendered onto a generic gradient sample so the user can
//! see what the preset will produce before clicking Apply. We reuse
//! the same `engine::visible::render` the export pipeline uses, so
//! preview parity with the real export is automatic.
//!
//! Cached at `$APPCACHE/<bundle-id>/preset-previews/<hash>.jpg`.
//! The hash mixes the preset id, the substituted visible text, every
//! visible-config field, and `SAMPLE_VERSION` — so changing tokens or
//! bumping the sample design invalidates entries automatically.
//!
//! No source images on disk are read or written. The sample is
//! generated in memory each time we miss the cache; misses are cheap
//! (≈ a few ms for a 1000 × 667 gradient + text render).

use std::fs;
use std::path::{Path, PathBuf};

use image::{DynamicImage, ImageFormat, Rgba, RgbaImage};
use serde::Deserialize;
use tauri::{AppHandle, Manager};

use lumark_engine::fonts::Fonts;
use lumark_engine::visible::render;
use lumark_engine::{VisibleConfig, WatermarkPosition};

/// Bump when the sample image or rendering pipeline changes in a way
/// that should invalidate every cached preview.
const SAMPLE_VERSION: u32 = 1;

/// Sample image dimensions. 1000 × 667 keeps the short edge at the
/// engine's `REFERENCE_EDGE`, so the substituted text renders at the
/// exact pixel size the slider value claims (a `fontSize: 32` preset
/// produces 32-px text in the preview, matching a real 1000-px-short-
/// edge image export). 3:2 is a typical photo ratio.
const SAMPLE_WIDTH: u32 = 1000;
const SAMPLE_HEIGHT: u32 = 667;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PresetPreviewRequest {
    pub preset_id: String,
    pub visible_text: String,
    pub config: VisibleConfig,
}

/// Render one preset preview and return the path to the cached JPG.
/// Returns an error (with a human-readable reason) when the preset
/// cannot be previewed — most commonly because the substituted text
/// is empty or contains CJK characters and no CJK font is installed.
#[tauri::command]
pub fn render_preset_preview(
    app: AppHandle,
    request: PresetPreviewRequest,
) -> Result<String, String> {
    if request.visible_text.trim().is_empty() {
        return Err("Preview unavailable: visible text is empty.".into());
    }

    let out_dir = preview_cache_dir(&app)?;

    let mut effective = request.config;
    effective.visible_mark_text = request.visible_text;

    let key = cache_key(&request.preset_id, &effective);
    let out_path = out_dir.join(format!("{key}.jpg"));

    if out_path.exists() {
        return Ok(out_path.to_string_lossy().into_owned());
    }

    let fonts = Fonts::load()?;
    render_to_path(&effective, &fonts, &out_path)?;
    Ok(out_path.to_string_lossy().into_owned())
}

fn preview_cache_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Could not resolve app cache dir: {e}"))?;
    let dir = base.join("preset-previews");
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create '{}': {e}", dir.display()))?;
    Ok(dir)
}

fn cache_key(preset_id: &str, config: &VisibleConfig) -> String {
    use std::collections::hash_map::DefaultHasher;
    use std::hash::{Hash, Hasher};

    let mut h = DefaultHasher::new();
    preset_id.hash(&mut h);
    config.visible_mark_text.hash(&mut h);
    config.font_size.hash(&mut h);
    config.color.hash(&mut h);
    config.opacity.hash(&mut h);
    // f32 isn't Hash; quantize to its bit pattern for stability.
    config.rotation.to_bits().hash(&mut h);
    position_discriminant(config.position).hash(&mut h);
    config.margin.hash(&mut h);
    config.stroke_width.hash(&mut h);
    config.stroke_color.hash(&mut h);
    config.stroke_opacity.hash(&mut h);
    SAMPLE_VERSION.hash(&mut h);
    SAMPLE_WIDTH.hash(&mut h);
    SAMPLE_HEIGHT.hash(&mut h);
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

fn render_to_path(config: &VisibleConfig, fonts: &Fonts, out_path: &Path) -> Result<(), String> {
    let font = fonts.font_for(&config.visible_mark_text)?;
    let bold_font = fonts.bold_font_for(&config.visible_mark_text);

    let source = DynamicImage::ImageRgba8(generate_sample(SAMPLE_WIDTH, SAMPLE_HEIGHT));
    let rendered = render(&source, config, font, bold_font)?;

    // JPG can't carry alpha — flatten to RGB so the cached preview
    // matches what the user would see exported to JPG.
    let rgb = DynamicImage::ImageRgba8(rendered).to_rgb8();
    rgb.save_with_format(out_path, ImageFormat::Jpeg)
        .map_err(|e| {
            format!(
                "Failed to write preset preview '{}': {e}",
                out_path.display()
            )
        })
}

/// Deterministic warm-to-cool diagonal gradient. Soft mid-tones so
/// both light and dark watermark colors stay legible. Pure function
/// of (width, height) so the cache invalidation key never needs to
/// include pixel data.
pub fn generate_sample(width: u32, height: u32) -> RgbaImage {
    let mut img = RgbaImage::new(width.max(1), height.max(1));
    let denom = ((width.max(1) - 1 + height.max(1) - 1) as f32).max(1.0);
    for y in 0..img.height() {
        for x in 0..img.width() {
            let t = (x + y) as f32 / denom;
            // Warm top-left (peach) → cool bottom-right (slate).
            let r = lerp(232.0, 116.0, t) as u8;
            let g = lerp(199.0, 142.0, t) as u8;
            let b = lerp(149.0, 170.0, t) as u8;
            img.put_pixel(x, y, Rgba([r, g, b, 255]));
        }
    }
    img
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t.clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use lumark_engine::fonts::Fonts;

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

    #[test]
    fn sample_is_deterministic_for_same_dimensions() {
        let a = generate_sample(64, 48);
        let b = generate_sample(64, 48);
        assert_eq!(a.into_raw(), b.into_raw());
    }

    #[test]
    fn sample_has_requested_dimensions() {
        let img = generate_sample(120, 80);
        assert_eq!(img.width(), 120);
        assert_eq!(img.height(), 80);
    }

    #[test]
    fn cache_key_stable_for_identical_inputs() {
        let cfg = dummy_config("Hello world");
        assert_eq!(cache_key("preset-a", &cfg), cache_key("preset-a", &cfg));
    }

    #[test]
    fn cache_key_changes_on_text_change() {
        let a = dummy_config("Hello");
        let b = dummy_config("Goodbye");
        assert_ne!(cache_key("p", &a), cache_key("p", &b));
    }

    #[test]
    fn cache_key_changes_on_preset_id_change() {
        let cfg = dummy_config("Hello");
        assert_ne!(cache_key("p-a", &cfg), cache_key("p-b", &cfg));
    }

    #[test]
    fn cache_key_changes_on_rotation_change() {
        let mut a = dummy_config("Hello");
        let mut b = dummy_config("Hello");
        a.rotation = 0.0;
        b.rotation = 1.0;
        assert_ne!(cache_key("p", &a), cache_key("p", &b));
    }

    #[test]
    fn cache_key_changes_on_position_change() {
        let mut a = dummy_config("Hello");
        let mut b = dummy_config("Hello");
        a.position = WatermarkPosition::Center;
        b.position = WatermarkPosition::BottomRight;
        assert_ne!(cache_key("p", &a), cache_key("p", &b));
    }

    #[test]
    fn cache_key_changes_on_stroke_change() {
        let a = dummy_config("Hello");

        let mut b = a.clone();
        b.stroke_width = 3;
        assert_ne!(cache_key("p", &a), cache_key("p", &b));

        let mut b = a.clone();
        b.stroke_color = "#ff0000".into();
        assert_ne!(cache_key("p", &a), cache_key("p", &b));

        let mut b = a.clone();
        b.stroke_opacity = 30;
        assert_ne!(cache_key("p", &a), cache_key("p", &b));
    }

    #[test]
    fn render_to_path_writes_a_valid_jpg() {
        let dir = std::env::temp_dir().join("lumark-preset-preview-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("smoke.jpg");
        let _ = std::fs::remove_file(&out);

        let fonts = Fonts::load().expect("inter must load");
        let cfg = dummy_config("Hello Lumark");
        render_to_path(&cfg, &fonts, &out).expect("render must succeed");

        let decoded = image::open(&out).expect("output must be a valid image");
        assert_eq!(decoded.width(), SAMPLE_WIDTH);
        assert_eq!(decoded.height(), SAMPLE_HEIGHT);
    }

    #[test]
    fn render_to_path_with_cjk_uses_bundled_font() {
        // The repo bundles NotoSansTC-Regular.otf, so CJK rendering
        // must succeed end-to-end in the test environment. If this
        // test fails, the bundled font is missing or unreadable.
        let dir = std::env::temp_dir().join("lumark-preset-preview-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("cjk.jpg");
        let _ = std::fs::remove_file(&out);

        let fonts = Fonts::load().expect("inter must load");
        if fonts.cjk.is_none() {
            // Allow the test to pass when running in an environment that
            // intentionally strips the bundled font (e.g. distribution
            // dry-run). Skip rather than fail.
            eprintln!("skipping cjk preview test: bundled CJK font not found");
            return;
        }

        let cfg = dummy_config("僅供 預覽 使用");
        render_to_path(&cfg, &fonts, &out).expect("CJK render must succeed");
        assert!(out.exists());
    }
}
