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

        let _ = on_progress.send(BatchProgress {
            current: i + 1,
            total,
            last_path: result.source_path.clone(),
            last_ok: result.success,
        });

        results.push(result);
    }

    results
}
