//! Tauri command: apply the visible watermark to a single image and save
//! it under the chosen output config.
//!
//! Frontend signature (camelCase keys):
//!
//! ```ts
//! invoke<ProcessingResult>("apply_visible_watermark", {
//!   imagePath: string,
//!   visibleConfig: VisibleWatermarkConfig,
//!   exportConfig: ExportConfig,
//! })
//! ```
//!
//! Always returns a `ProcessingResult` (success or error). The command
//! never panics; failures are reported through the result, so a batch
//! caller can show per-image success/failure.

use serde::Serialize;
use std::path::Path;

use lumark_engine::fonts::Fonts;
use lumark_engine::{
    export::{build_output_path, encode_to_path},
    visible::render,
    ExportConfig, VisibleConfig,
};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessingResult {
    pub source_path: String,
    pub output_path: String,
    pub success: bool,
    pub error: Option<String>,
}

impl ProcessingResult {
    fn ok(source: &str, output: String) -> Self {
        Self {
            source_path: source.to_string(),
            output_path: output,
            success: true,
            error: None,
        }
    }
    fn fail(source: &str, msg: String) -> Self {
        Self {
            source_path: source.to_string(),
            output_path: String::new(),
            success: false,
            error: Some(msg),
        }
    }
}

/// Apply the visible watermark to one image and write the result to disk.
#[tauri::command]
pub fn apply_visible_watermark(
    image_path: String,
    visible_config: VisibleConfig,
    export_config: ExportConfig,
) -> ProcessingResult {
    // Load fonts. This is cheap (Inter is embedded; CJK is a single fs read).
    let fonts = match Fonts::load() {
        Ok(f) => f,
        Err(e) => return ProcessingResult::fail(&image_path, e),
    };

    // Pick the font for this text.
    let font = match fonts.font_for(&visible_config.visible_mark_text) {
        Ok(f) => f,
        Err(e) => return ProcessingResult::fail(&image_path, e),
    };

    // Load the source image.
    let source = match image::open(&image_path) {
        Ok(img) => img,
        Err(e) => {
            return ProcessingResult::fail(
                &image_path,
                format!("Could not open source image: {e}"),
            );
        }
    };

    // Refuse to export an effectively-empty watermark — that's a UX trap
    // (user thinks something happened, but the output is identical to
    // the input). The frontend gates this too, but the backend stays
    // honest.
    if visible_config.visible_mark_text.trim().is_empty() {
        return ProcessingResult::fail(
            &image_path,
            "Visible watermark text is empty. Enter some text first.".to_string(),
        );
    }

    // Render. Pass the optional real-bold font so the export matches
    // the CSS preview's font-weight: 700 pixel-for-pixel when the
    // user has dropped Inter-Bold.ttf into resources/fonts/.
    let bold_font = fonts.bold_font_for(&visible_config.visible_mark_text);
    let rendered = match render(&source, &visible_config, font, bold_font) {
        Ok(img) => img,
        Err(e) => return ProcessingResult::fail(&image_path, e),
    };

    // Hidden mark forces PNG — but Milestone B does not actually embed
    // anything. The format coercion is still implemented because the UI
    // already reflects it; the embed is wired up in Milestone C.
    let effective_format = export_config.format;

    // Compute output path.
    let out_path = match build_output_path(
        Path::new(&image_path),
        &export_config,
        effective_format,
    ) {
        Ok(p) => p,
        Err(e) => return ProcessingResult::fail(&image_path, e),
    };

    // Encode.
    if let Err(e) = encode_to_path(
        &rendered,
        &out_path,
        effective_format,
        export_config.quality,
    ) {
        return ProcessingResult::fail(&image_path, e);
    }

    ProcessingResult::ok(&image_path, out_path.to_string_lossy().into_owned())
}
