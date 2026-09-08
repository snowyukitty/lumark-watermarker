use super::batch::InvisibleWatermarkConfig;
use lumark_engine::export::{build_output_path, suggest_output_path, ExportConfig, OutputFormat};
use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlannedOutput {
    source_path: String,
    output_path: String,
}

#[tauri::command]
pub async fn plan_export(
    image_paths: Vec<String>,
    export_config: ExportConfig,
    invisible_config: InvisibleWatermarkConfig,
) -> Result<Vec<PlannedOutput>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let format = if invisible_config.enabled
            && invisible_config.mode == "embed"
            && !invisible_config.hidden_mark_text.trim().is_empty()
        {
            OutputFormat::Png
        } else {
            export_config.format
        };
        let mut reserved = std::collections::HashSet::new();
        image_paths
            .into_iter()
            .map(|source| {
                let candidate =
                    build_output_path(std::path::Path::new(&source), &export_config, format)?;
                let output = suggest_output_path(&candidate, &mut reserved)?;
                Ok(PlannedOutput {
                    source_path: source,
                    output_path: output.to_string_lossy().into_owned(),
                })
            })
            .collect()
    })
    .await
    .map_err(|e| e.to_string())?
}
