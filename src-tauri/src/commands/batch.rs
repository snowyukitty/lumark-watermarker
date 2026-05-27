//! Tauri command: process a batch of images through the visible
//! watermark engine, returning per-image results.
//!
//! Behaviour:
//! - Each image is processed independently. One failure does not abort
//!   the rest of the batch.
//! - Fonts are loaded **once** for the batch and reused.
//! - Progress events are emitted to the frontend over a Tauri channel
//!   so the UI can show "n / total" without polling.
//! - Every step writes a `[lumark]` line to BOTH stdout and stderr
//!   (with explicit flush) so a stuck or silent run is visible in the
//!   `pnpm tauri dev` terminal regardless of which stream the host
//!   shell is capturing.
//!
//! Frontend signature (camelCase):
//!
//! ```ts
//! invoke<ProcessingResult[]>("process_batch", {
//!   imagePaths: string[],
//!   visibleConfig: VisibleWatermarkConfig,
//!   exportConfig: ExportConfig,
//!   onProgress?: Channel<BatchProgress>,
//! })
//! ```

use serde::Serialize;
use std::io::Write;
use std::path::Path;
use tauri::ipc::Channel;

use lumark_engine::fonts::Fonts;
use lumark_engine::image_overlay::{render_image_overlay, ImageWatermarkConfig};
use lumark_engine::steganography::lsb_embed;
use lumark_engine::{
    export::{build_output_path, encode_to_path, OutputFormat},
    visible::render,
    ExportConfig, VisibleConfig,
};

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvisibleWatermarkConfig {
    pub enabled: bool,
    pub mode: String,
    pub hidden_mark_text: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BatchProgress {
    pub current: usize,
    pub total: usize,
    pub last_path: String,
    pub last_ok: bool,
}

/// Per-image result returned by `process_batch`. The frontend mirrors
/// the shape in `src/lib/types.ts::ProcessingResult`.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessingResult {
    pub source_path: String,
    pub output_path: String,
    pub success: bool,
    pub error: Option<String>,
}

/// Print `msg` to BOTH stdout and stderr with explicit flush. Some
/// Windows terminals only display one stream, and Rust buffers stdout
/// until newline-at-process-exit — that's how `[lumark]` log lines
/// disappeared in early debugging. With this helper every line shows
/// up immediately on the first stream the host captures.
fn log_line(msg: &str) {
    let formatted = format!("[lumark] {msg}");
    let _ = writeln!(std::io::stdout(), "{}", formatted);
    let _ = std::io::stdout().flush();
    let _ = writeln!(std::io::stderr(), "{}", formatted);
    let _ = std::io::stderr().flush();
}

#[tauri::command]
pub fn process_batch(
    image_paths: Vec<String>,
    visible_config: VisibleConfig,
    image_watermark_config: ImageWatermarkConfig,
    image_watermark_path: Option<String>,
    invisible_config: InvisibleWatermarkConfig,
    export_config: ExportConfig,
    on_progress: Channel<BatchProgress>,
) -> Vec<ProcessingResult> {
    let original_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(|info| {
        let msg = format!("RUST PANIC in process_batch: {info}");
        let _ = writeln!(std::io::stderr(), "[lumark] {msg}");
        let _ = std::io::stderr().flush();
    }));
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        run_batch(
            image_paths.clone(),
            visible_config,
            image_watermark_config,
            image_watermark_path,
            invisible_config,
            export_config,
            on_progress,
        )
    }));
    std::panic::set_hook(original_hook);

    match result {
        Ok(results) => results,
        Err(_) => image_paths
            .into_iter()
            .map(|p| ProcessingResult {
                source_path: p,
                output_path: String::new(),
                success: false,
                error: Some(
                    "Internal error in export pipeline (panic). Check the tauri dev terminal for [lumark] details.".to_string(),
                ),
            })
            .collect(),
    }
}

fn run_batch(
    image_paths: Vec<String>,
    visible_config: VisibleConfig,
    image_watermark_config: ImageWatermarkConfig,
    image_watermark_path: Option<String>,
    invisible_config: InvisibleWatermarkConfig,
    export_config: ExportConfig,
    on_progress: Channel<BatchProgress>,
) -> Vec<ProcessingResult> {
    let total = image_paths.len();
    let mut results = Vec::with_capacity(total);

    let has_text = !visible_config.visible_mark_text.trim().is_empty();
    let has_image_wm = image_watermark_config.enabled && image_watermark_path.is_some();
    let has_hidden = invisible_config.enabled
        && invisible_config.mode == "embed"
        && !invisible_config.hidden_mark_text.trim().is_empty();

    log_line(&format!(
        "process_batch INVOKED: {total} image(s), format={:?}, out_dir={:?}, text={:?}, image_overlay={}, hidden_mark={}",
        export_config.format, export_config.output_dir, visible_config.visible_mark_text,
        if has_image_wm { "yes" } else { "no" },
        if has_hidden { "yes" } else { "no" },
    ));

    // Pre-flight: output_dir must exist and be a directory.
    if export_config.output_dir.trim().is_empty() {
        let msg = "Output directory is not selected.".to_string();
        log_line(&format!("ABORT pre-flight: {msg}"));
        return fail_all(&image_paths, &msg);
    }
    match std::fs::metadata(&export_config.output_dir) {
        Ok(m) if !m.is_dir() => {
            let msg = format!(
                "Output path exists but is not a directory: {}",
                export_config.output_dir
            );
            log_line(&format!("ABORT pre-flight: {msg}"));
            return fail_all(&image_paths, &msg);
        }
        Err(e) => {
            let msg = format!(
                "Output directory cannot be accessed: {} ({e})",
                export_config.output_dir
            );
            log_line(&format!("ABORT pre-flight: {msg}"));
            return fail_all(&image_paths, &msg);
        }
        Ok(_) => { /* it's a directory — proceed */ }
    }

    // Pre-flight: at least one watermark must be active.
    if !has_text && !has_image_wm && !has_hidden {
        let msg = "No watermark configured. Add text, enable image overlay, or enable hidden mark.".to_string();
        log_line(&format!("ABORT pre-flight: {msg}"));
        return fail_all(&image_paths, &msg);
    }

    // Load overlay image once if enabled.
    let overlay_image = if has_image_wm {
        let path = image_watermark_path.as_deref().unwrap();
        log_line(&format!("loading overlay image: {path}"));
        match image::open(path) {
            Ok(img) => {
                let rgba = img.to_rgba8();
                log_line(&format!(
                    "overlay loaded: {}×{} px",
                    rgba.width(),
                    rgba.height()
                ));
                Some(rgba)
            }
            Err(e) => {
                let msg = format!("Cannot open overlay image: {e}");
                log_line(&format!("ABORT overlay load: {msg}"));
                return fail_all(&image_paths, &msg);
            }
        }
    } else {
        None
    };

    // Load fonts (only needed when text watermark is active, but
    // load unconditionally for simplicity — Fonts::load() is cheap).
    let fonts = match Fonts::load() {
        Ok(f) => f,
        Err(e) => {
            log_line(&format!("ABORT font load: {e}"));
            return fail_all(&image_paths, &e);
        }
    };

    let (font, bold_font) = if has_text {
        let f = match fonts.font_for(&visible_config.visible_mark_text) {
            Ok(f) => f,
            Err(e) => {
                log_line(&format!("ABORT font_for: {e}"));
                return fail_all(&image_paths, &e);
            }
        };
        let bf = fonts.bold_font_for(&visible_config.visible_mark_text);
        log_line(&format!(
            "fonts: regular={}, bold={}",
            "Inter (variable, regular axis)",
            if bf.is_some() {
                "Inter-Bold.ttf (true bold; mirrored into WASM preview)"
            } else {
                "synthetic (2-pass offset)"
            },
        ));
        (Some(f), bf)
    } else {
        (None, None)
    };

    let hidden_text = if has_hidden {
        Some(invisible_config.hidden_mark_text.as_str())
    } else {
        None
    };

    for (i, image_path) in image_paths.iter().enumerate() {
        log_line(&format!("[{}/{}] processing: {image_path}", i + 1, total));
        let result = process_one(
            image_path,
            &visible_config,
            has_text,
            &image_watermark_config,
            overlay_image.as_ref(),
            hidden_text,
            &export_config,
            font,
            bold_font,
        );
        if result.success {
            log_line(&format!(
                "[{}/{}] OK: wrote {}",
                i + 1,
                total,
                result.output_path
            ));
        } else {
            log_line(&format!(
                "[{}/{}] FAIL: {}",
                i + 1,
                total,
                result.error.as_deref().unwrap_or("<no error message>")
            ));
        }

        let _ = on_progress.send(BatchProgress {
            current: i + 1,
            total,
            last_path: result.source_path.clone(),
            last_ok: result.success,
        });

        results.push(result);
    }

    let ok = results.iter().filter(|r| r.success).count();
    log_line(&format!("process_batch DONE: {ok}/{total} succeeded"));
    results
}

/// Process one image: open → image overlay → text render → lsb embed → encode.
fn process_one(
    image_path: &str,
    visible_config: &VisibleConfig,
    has_text: bool,
    image_wm_config: &ImageWatermarkConfig,
    overlay_image: Option<&image::RgbaImage>,
    hidden_text: Option<&str>,
    export_config: &ExportConfig,
    font: Option<&ab_glyph::FontVec>,
    bold_font: Option<&ab_glyph::FontVec>,
) -> ProcessingResult {
    let source = match image::open(image_path) {
        Ok(img) => img,
        Err(e) => {
            return ProcessingResult {
                source_path: image_path.to_string(),
                output_path: String::new(),
                success: false,
                error: Some(format!("Could not open source image: {e}")),
            };
        }
    };

    let mut canvas = source.to_rgba8();

    // Step 1: image overlay (logo/signature) — composited first so
    // text sits on top.
    if let Some(overlay) = overlay_image {
        if let Err(e) = render_image_overlay(&mut canvas, overlay, image_wm_config) {
            return ProcessingResult {
                source_path: image_path.to_string(),
                output_path: String::new(),
                success: false,
                error: Some(format!("Image overlay failed: {e}")),
            };
        }
    }

    // Step 2: text watermark.
    let mut rendered = if has_text {
        let text_source = image::DynamicImage::ImageRgba8(canvas);
        match render(&text_source, visible_config, font.unwrap(), bold_font) {
            Ok(img) => img,
            Err(e) => {
                return ProcessingResult {
                    source_path: image_path.to_string(),
                    output_path: String::new(),
                    success: false,
                    error: Some(format!("Text render failed: {e}")),
                };
            }
        }
    } else {
        canvas
    };

    // Step 3: LSB steganography — embed hidden text.
    // Forces output format to PNG (LSB is destroyed by lossy encoding).
    let effective_format = if hidden_text.is_some() {
        OutputFormat::Png
    } else {
        export_config.format
    };

    if let Some(text) = hidden_text {
        if let Err(e) = lsb_embed(&mut rendered, text) {
            return ProcessingResult {
                source_path: image_path.to_string(),
                output_path: String::new(),
                success: false,
                error: Some(format!("Hidden mark embed failed: {e}")),
            };
        }
    }

    let out_path =
        match build_output_path(Path::new(image_path), export_config, effective_format) {
            Ok(p) => p,
            Err(e) => {
                return ProcessingResult {
                    source_path: image_path.to_string(),
                    output_path: String::new(),
                    success: false,
                    error: Some(e),
                };
            }
        };
    if let Err(e) = encode_to_path(
        &rendered,
        &out_path,
        effective_format,
        export_config.quality,
    ) {
        return ProcessingResult {
            source_path: image_path.to_string(),
            output_path: String::new(),
            success: false,
            error: Some(e),
        };
    }
    ProcessingResult {
        source_path: image_path.to_string(),
        output_path: out_path.to_string_lossy().into_owned(),
        success: true,
        error: None,
    }
}

fn fail_all(image_paths: &[String], err: &str) -> Vec<ProcessingResult> {
    image_paths
        .iter()
        .map(|p| ProcessingResult {
            source_path: p.clone(),
            output_path: String::new(),
            success: false,
            error: Some(err.to_string()),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};
    use lumark_engine::export::{FilenameRule, OutputFormat};
    use lumark_engine::visible::WatermarkPosition;

    fn no_image_wm() -> ImageWatermarkConfig {
        ImageWatermarkConfig::default()
    }

    #[test]
    fn process_one_writes_a_file_end_to_end() {
        let dir = std::env::temp_dir().join("lumark-batch-test");
        std::fs::create_dir_all(&dir).unwrap();
        let src_path = dir.join("source.png");
        let src = RgbaImage::from_pixel(800, 600, Rgba([200, 200, 200, 255]));
        src.save(&src_path).unwrap();

        let out_dir = dir.join("out");
        std::fs::create_dir_all(&out_dir).unwrap();

        let font = lumark_engine::fonts::Fonts::load().unwrap().latin;
        let visible_cfg = VisibleConfig {
            visible_mark_text: "hello".to_string(),
            font_size: 40,
            color: "#ff0000".to_string(),
            opacity: 80,
            rotation: -15.0,
            position: WatermarkPosition::Center,
            margin: 24,
            ..Default::default()
        };
        let export_cfg = ExportConfig {
            output_dir: out_dir.to_string_lossy().into_owned(),
            format: OutputFormat::Png,
            quality: 100,
            preserve_exif: false,
            filename_rule: FilenameRule::OriginalLumark,
            filename_custom: String::new(),
        };

        let result = process_one(
            &src_path.to_string_lossy(),
            &visible_cfg,
            true,
            &no_image_wm(),
            None,
            None,
            &export_cfg,
            Some(&font),
            None,
        );

        assert!(result.success, "process_one failed: {:?}", result.error);
        assert!(
            std::path::Path::new(&result.output_path).exists(),
            "output file not on disk: {}",
            result.output_path
        );
        let meta = std::fs::metadata(&result.output_path).unwrap();
        assert!(meta.len() > 200, "output too small: {} bytes", meta.len());
    }

    #[test]
    fn process_one_reports_missing_output_dir() {
        let dir = std::env::temp_dir().join("lumark-batch-test-missing");
        std::fs::create_dir_all(&dir).unwrap();
        let src_path = dir.join("src.png");
        RgbaImage::from_pixel(40, 40, Rgba([0, 0, 0, 255]))
            .save(&src_path)
            .unwrap();

        let font = lumark_engine::fonts::Fonts::load().unwrap().latin;
        let result = process_one(
            &src_path.to_string_lossy(),
            &VisibleConfig {
                visible_mark_text: "x".to_string(),
                font_size: 12,
                color: "#000000".to_string(),
                opacity: 100,
                rotation: 0.0,
                position: WatermarkPosition::Center,
                margin: 4,
                ..Default::default()
            },
            true,
            &no_image_wm(),
            None,
            None,
            &ExportConfig {
                output_dir: "Z:\\definitely\\does\\not\\exist".to_string(),
                format: OutputFormat::Png,
                quality: 100,
                preserve_exif: false,
                filename_rule: FilenameRule::OriginalLumark,
                filename_custom: String::new(),
            },
            Some(&font),
            None,
        );

        assert!(!result.success);
        let err = result.error.unwrap();
        assert!(err.contains("Output directory"), "got: {err}");
    }

    #[test]
    fn process_one_supports_jpg_and_webp() {
        let dir = std::env::temp_dir().join("lumark-format-test");
        std::fs::create_dir_all(&dir).unwrap();
        let src_path = dir.join("source.png");
        RgbaImage::from_pixel(400, 300, Rgba([220, 100, 50, 255]))
            .save(&src_path)
            .unwrap();

        let out_dir = dir.join("out-formats");
        std::fs::create_dir_all(&out_dir).unwrap();

        let font = lumark_engine::fonts::Fonts::load().unwrap().latin;
        let visible_cfg = VisibleConfig {
            visible_mark_text: "x".to_string(),
            font_size: 32,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 16,
            ..Default::default()
        };

        for fmt in [OutputFormat::Png, OutputFormat::Jpg, OutputFormat::Webp] {
            let export_cfg = ExportConfig {
                output_dir: out_dir.to_string_lossy().into_owned(),
                format: fmt,
                quality: 92,
                preserve_exif: false,
                filename_rule: FilenameRule::OriginalLumark,
                filename_custom: String::new(),
            };
            let r = process_one(
                &src_path.to_string_lossy(),
                &visible_cfg,
                true,
                &no_image_wm(),
                None,
                None,
                &export_cfg,
                Some(&font),
                None,
            );
            assert!(r.success, "format {fmt:?} failed: {:?}", r.error);
            assert!(std::path::Path::new(&r.output_path).exists());
            std::fs::remove_file(&r.output_path).ok();
        }
    }

    #[test]
    fn process_one_with_image_overlay_only() {
        let dir = std::env::temp_dir().join("lumark-overlay-test");
        std::fs::create_dir_all(&dir).unwrap();
        let src_path = dir.join("source.png");
        RgbaImage::from_pixel(800, 600, Rgba([255, 255, 255, 255]))
            .save(&src_path)
            .unwrap();

        let out_dir = dir.join("out-overlay");
        std::fs::create_dir_all(&out_dir).unwrap();

        let overlay = RgbaImage::from_pixel(50, 50, Rgba([255, 0, 0, 255]));
        let iw_config = ImageWatermarkConfig {
            enabled: true,
            opacity: 100,
            scale: 100,
            position: WatermarkPosition::BottomRight,
            margin: 10,
        };
        let export_cfg = ExportConfig {
            output_dir: out_dir.to_string_lossy().into_owned(),
            format: OutputFormat::Png,
            quality: 100,
            preserve_exif: false,
            filename_rule: FilenameRule::OriginalLumark,
            filename_custom: String::new(),
        };

        let r = process_one(
            &src_path.to_string_lossy(),
            &VisibleConfig::default(),
            false,
            &iw_config,
            Some(&overlay),
            None,
            &export_cfg,
            None,
            None,
        );
        assert!(r.success, "overlay-only export failed: {:?}", r.error);
        assert!(std::path::Path::new(&r.output_path).exists());
    }
}
