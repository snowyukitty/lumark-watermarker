//! Tauri commands: save and load watermark profile JSON files.

use serde::{Deserialize, Serialize};
use std::io::Write;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatermarkProfile {
    pub name: String,
    pub visible_config: serde_json::Value,
    pub image_watermark_config: serde_json::Value,
    pub invisible_config: serde_json::Value,
    pub token_values: serde_json::Value,
}

#[tauri::command]
pub fn save_profile(path: String, profile: WatermarkProfile) -> Result<(), String> {
    let json =
        serde_json::to_string_pretty(&profile).map_err(|e| format!("Serialize failed: {e}"))?;
    let mut file =
        std::fs::File::create(&path).map_err(|e| format!("Cannot create '{path}': {e}"))?;
    file.write_all(json.as_bytes())
        .map_err(|e| format!("Write failed: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn load_profile(path: String) -> Result<WatermarkProfile, String> {
    let data = std::fs::read_to_string(&path)
        .map_err(|e| format!("Cannot read '{path}': {e}"))?;
    serde_json::from_str(&data).map_err(|e| format!("Invalid profile JSON: {e}"))
}
