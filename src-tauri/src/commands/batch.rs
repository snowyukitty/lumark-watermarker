//! Tauri command: process a batch of images through the visible
//! watermark engine, returning per-image results.
//!
//! Behaviour:
//! - Each image is processed independently. One failure does not abort
//!   the rest of the batch.
//! - Fonts are loaded **once** for the batch and reused.
//! - Progress events are emitted to the frontend over a Tauri channel
//!   so the UI can show "n / total" without polling.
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
use std::path::Path;
use tauri::ipc::Channel;

use crate::commands::visible_watermark::ProcessingResult;
use crate::engine::fonts::Fonts;
use crate::engine::{
    export::{build_output_path, encode_to_path},
    visible::render,
    ExportConfig, VisibleConfig,
};

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BatchProgress {
    /// 1-indexed image being processed.
    pub current: usize,
    /// Total number of images in the batch.
    pub total: usize,
    /// The image path that just finished (success or failure).
    pub last_path: String,
    /// Whether the last image succeeded.
    pub last_ok: bool,
}

#[tauri::command]
pub fn process_batch(
    image_paths: Vec<String>,
    visible_config: VisibleConfig,
    export_config: ExportConfig,
    on_progress: Channel<BatchProgress>,
) -> Vec<ProcessingResult> {
    let total = image_paths.len();
    let mut results = Vec::with_capacity(total);

    // Loud logging so any export run is visible in the `pnpm tauri dev`
    // terminal. Earlier "no image was generated" bug reports were hard
    // to diagnose because all failures lived inside per-image results
    // the user did not necessarily see.
    eprintln!(
        "[lumark] process_batch: {} image(s), format={:?}, out_dir={:?}, text={:?}",
        total,
        export_config.format,
        export_config.output_dir,
        visible_config.visible_mark_text,
    );

    // Pre-flight: refuse early if the output directory is missing or
    // unwritable. Without this the per-image errors all say the same
    // thing and the user has no top-level signal that the *folder* is
    // the problem.
    if export_config.output_dir.trim().is_empty() {
        let msg = "Output directory is not selected.".to_string();
        eprintln!("[lumark] process_batch ABORT: {msg}");
        for path in &image_paths {
            results.push(ProcessingResult {
                source_path: path.clone(),
                output_path: String::new(),
                success: false,
                error: Some(msg.clone()),
            });
        }
        return results;
    }
    if !std::path::Path::new(&export_config.output_dir).is_dir() {
        let msg = format!(
            "Output directory does not exist: {}",
            export_config.output_dir
        );
        eprintln!("[lumark] process_batch ABORT: {msg}");
        for path in &image_paths {
            results.push(ProcessingResult {
                source_path: path.clone(),
                output_path: String::new(),
                success: false,
                error: Some(msg.clone()),
            });
        }
        return results;
    }

    // Load fonts once. If that fails (Inter parse error — unlikely), all
    // images fail with the same message.
    let fonts = match Fonts::load() {
        Ok(f) => f,
        Err(e) => {
            for path in &image_paths {
                results.push(ProcessingResult {
                    source_path: path.clone(),
                    output_path: String::new(),
                    success: false,
                    error: Some(e.clone()),
                });
            }
            return results;
        }
    };

    let trimmed_text = visible_config.visible_mark_text.trim();
    if trimmed_text.is_empty() {
        for path in &image_paths {
            results.push(ProcessingResult {
                source_path: path.clone(),
                output_path: String::new(),
                success: false,
                error: Some(
                    "Visible watermark text is empty. Enter some text first.".to_string(),
                ),
            });
        }
        return results;
    }

    // Resolve the font for this text once.
    let font = match fonts.font_for(&visible_config.visible_mark_text) {
        Ok(f) => f,
        Err(e) => {
            for path in &image_paths {
                results.push(ProcessingResult {
                    source_path: path.clone(),
                    output_path: String::new(),
                    success: false,
                    error: Some(e.clone()),
                });
            }
            return results;
        }
    };

    for (i, image_path) in image_paths.iter().enumerate() {
        eprintln!("[lumark] [{}/{}] processing: {image_path}", i + 1, total);
        let result = (|| -> ProcessingResult {
            let source = match image::open(image_path) {
                Ok(img) => img,
                Err(e) => {
                    return ProcessingResult {
                        source_path: image_path.clone(),
                        output_path: String::new(),
                        success: false,
                        error: Some(format!("Could not open source image: {e}")),
                    };
                }
            };

            let rendered = match render(&source, &visible_config, font) {
                Ok(img) => img,
                Err(e) => {
                    return ProcessingResult {
                        source_path: image_path.clone(),
                        output_path: String::new(),
                        success: false,
                        error: Some(e),
                    };
                }
            };

            let out_path = match build_output_path(
                Path::new(image_path),
                &export_config,
                export_config.format,
            ) {
                Ok(p) => p,
                Err(e) => {
                    return ProcessingResult {
                        source_path: image_path.clone(),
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
                    source_path: image_path.clone(),
                    output_path: String::new(),
                    success: false,
                    error: Some(e),
                };
            }

            ProcessingResult {
                source_path: image_path.clone(),
                output_path: out_path.to_string_lossy().into_owned(),
                success: true,
                error: None,
            }
        })();

        if result.success {
            eprintln!("[lumark] [{}/{}] OK: wrote {}", i + 1, total, result.output_path);
        } else {
            eprintln!(
                "[lumark] [{}/{}] FAIL: {}",
                i + 1,
                total,
                result.error.as_deref().unwrap_or("<no error message>")
            );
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
    eprintln!("[lumark] process_batch done: {ok}/{total} succeeded");

    results
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::engine::export::{FilenameRule, OutputFormat};
    use crate::engine::visible::WatermarkPosition;
    use image::{Rgba, RgbaImage};

    /// Per-image logic mirroring what process_batch does, but without
    /// the Tauri Channel (so it's unit-testable).
    fn process_one(
        image_path: &str,
        visible_config: &VisibleConfig,
        export_config: &ExportConfig,
        font: &ab_glyph::FontVec,
    ) -> ProcessingResult {
        let source = match image::open(image_path) {
            Ok(img) => img,
            Err(e) => {
                return ProcessingResult {
                    source_path: image_path.to_string(),
                    output_path: String::new(),
                    success: false,
                    error: Some(format!("open: {e}")),
                };
            }
        };
        let rendered = match crate::engine::visible::render(&source, visible_config, font) {
            Ok(img) => img,
            Err(e) => {
                return ProcessingResult {
                    source_path: image_path.to_string(),
                    output_path: String::new(),
                    success: false,
                    error: Some(e),
                };
            }
        };
        let out_path = match crate::engine::export::build_output_path(
            std::path::Path::new(image_path),
            export_config,
            export_config.format,
        ) {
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
        if let Err(e) = crate::engine::export::encode_to_path(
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

    #[test]
    fn process_one_writes_a_file_end_to_end() {
        // Real source image on disk.
        let dir = std::env::temp_dir().join("lumark-batch-test");
        std::fs::create_dir_all(&dir).unwrap();
        let src_path = dir.join("source.png");
        let src = RgbaImage::from_pixel(800, 600, Rgba([200, 200, 200, 255]));
        src.save(&src_path).unwrap();

        let out_dir = dir.join("out");
        std::fs::create_dir_all(&out_dir).unwrap();

        let font = crate::engine::fonts::Fonts::load().unwrap().latin;
        let visible_cfg = VisibleConfig {
            visible_mark_text: "hello".to_string(),
            font_size: 40,
            color: "#ff0000".to_string(),
            opacity: 80,
            rotation: -15.0,
            position: WatermarkPosition::Center,
            margin: 24,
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
        );

        assert!(result.success, "process_one failed: {:?}", result.error);
        assert!(
            std::path::Path::new(&result.output_path).exists(),
            "output file not on disk: {}",
            result.output_path
        );
        // File must not be empty / corrupted.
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

        let font = crate::engine::fonts::Fonts::load().unwrap().latin;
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
        );

        assert!(!result.success);
        let err = result.error.unwrap();
        // Per-image error must clearly indicate the directory problem.
        assert!(err.contains("Output directory"), "got: {err}");
    }
}
