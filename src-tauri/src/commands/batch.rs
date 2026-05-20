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
use lumark_engine::{
    export::{build_output_path, encode_to_path},
    visible::render,
    ExportConfig, VisibleConfig,
};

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
    export_config: ExportConfig,
    on_progress: Channel<BatchProgress>,
) -> Vec<ProcessingResult> {
    // Catch any panic inside the command so an unexpected crash becomes
    // a per-image error string instead of a silently-aborted webview.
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
    export_config: ExportConfig,
    on_progress: Channel<BatchProgress>,
) -> Vec<ProcessingResult> {
    let total = image_paths.len();
    let mut results = Vec::with_capacity(total);

    log_line(&format!(
        "process_batch INVOKED: {total} image(s), format={:?}, out_dir={:?}, text={:?}",
        export_config.format, export_config.output_dir, visible_config.visible_mark_text,
    ));

    // Pre-flight: output_dir must exist and be a directory. Use
    // std::fs::metadata so the actual OS error (permission denied, path
    // not UTF-8, network unreachable) is surfaced — not just a vague
    // "doesn't exist".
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

    // Pre-flight: text must not be empty.
    if visible_config.visible_mark_text.trim().is_empty() {
        let msg = "Visible watermark text is empty. Enter some text first.".to_string();
        log_line(&format!("ABORT pre-flight: {msg}"));
        return fail_all(&image_paths, &msg);
    }

    // Load fonts.
    let fonts = match Fonts::load() {
        Ok(f) => f,
        Err(e) => {
            log_line(&format!("ABORT font load: {e}"));
            return fail_all(&image_paths, &e);
        }
    };

    // Resolve regular + optional bold font for this text once.
    let font = match fonts.font_for(&visible_config.visible_mark_text) {
        Ok(f) => f,
        Err(e) => {
            log_line(&format!("ABORT font_for: {e}"));
            return fail_all(&image_paths, &e);
        }
    };
    let bold_font = fonts.bold_font_for(&visible_config.visible_mark_text);
    log_line(&format!(
        "fonts: regular={}, bold={}",
        "Inter (variable, regular axis)",
        if bold_font.is_some() {
            "Inter-Bold.ttf (true bold; mirrored into WASM preview)"
        } else {
            "synthetic (2-pass offset)"
        },
    ));

    for (i, image_path) in image_paths.iter().enumerate() {
        log_line(&format!("[{}/{}] processing: {image_path}", i + 1, total));
        let result = process_one(image_path, &visible_config, &export_config, font, bold_font);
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

/// Process one image through the full pipeline — open → render → build
/// output path → encode. Returns a `ProcessingResult` with `success`
/// and `output_path` set on success, or an `error` string on failure.
fn process_one(
    image_path: &str,
    visible_config: &VisibleConfig,
    export_config: &ExportConfig,
    font: &ab_glyph::FontVec,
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
    let rendered = match render(&source, visible_config, font, bold_font) {
        Ok(img) => img,
        Err(e) => {
            return ProcessingResult {
                source_path: image_path.to_string(),
                output_path: String::new(),
                success: false,
                error: Some(format!("Render failed: {e}")),
            };
        }
    };
    let out_path =
        match build_output_path(Path::new(image_path), export_config, export_config.format) {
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
        export_config.format,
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
            &export_cfg,
            &font,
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
            &ExportConfig {
                output_dir: "Z:\\definitely\\does\\not\\exist".to_string(),
                format: OutputFormat::Png,
                quality: 100,
                preserve_exif: false,
                filename_rule: FilenameRule::OriginalLumark,
                filename_custom: String::new(),
            },
            &font,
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
                &export_cfg,
                &font,
                None,
            );
            assert!(r.success, "format {fmt:?} failed: {:?}", r.error);
            assert!(std::path::Path::new(&r.output_path).exists());
            // Each format must clean up after itself for the next iteration.
            std::fs::remove_file(&r.output_path).ok();
        }
    }
}
