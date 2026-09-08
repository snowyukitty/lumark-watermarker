//! Exact dry-run estimate using the same pixel and encoding pipeline as export.
use super::batch::{render_source, InvisibleWatermarkConfig};
use lumark_engine::export::{encode_to_memory_size, OutputFormat};
use lumark_engine::fonts::Fonts;
use lumark_engine::{ExportConfig, ImageWatermarkConfig, VisibleConfig};

#[tauri::command]
pub async fn estimate_file_size(
    image_path: String,
    visible_config: VisibleConfig,
    image_watermark_config: ImageWatermarkConfig,
    image_watermark_path: Option<String>,
    invisible_config: InvisibleWatermarkConfig,
    export_config: ExportConfig,
) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        lumark_engine::validation::visible(&visible_config)?;
        lumark_engine::validation::image(&image_watermark_config)?;
        let logo = if image_watermark_config.enabled {
            Some(
                image::open(image_watermark_path.ok_or("No logo selected")?)
                    .map_err(|e| e.to_string())?
                    .to_rgba8(),
            )
        } else {
            None
        };
        let fonts = Fonts::load()?;
        let has_text = !visible_config.visible_mark_text.trim().is_empty();
        let font = if has_text {
            Some(fonts.font_for(&visible_config.visible_mark_text)?)
        } else {
            None
        };
        let hidden = (invisible_config.enabled
            && invisible_config.mode == "embed"
            && !invisible_config.hidden_mark_text.trim().is_empty())
        .then_some(invisible_config.hidden_mark_text.as_str());
        let pixels = render_source(
            &image_path,
            &visible_config,
            has_text,
            &image_watermark_config,
            logo.as_ref(),
            hidden,
            font,
            fonts.bold_font_for(&visible_config.visible_mark_text),
        )?;
        let format = if hidden.is_some() {
            OutputFormat::Png
        } else {
            export_config.format
        };
        encode_to_memory_size(&pixels, format, export_config.quality)
    })
    .await
    .map_err(|e| e.to_string())?
}
