//! Tauri commands: save and load watermark profile JSON files.

use serde::{Deserialize, Serialize};
use std::io::Write;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WatermarkProfile {
    #[serde(default = "profile_version")]
    pub version: u32,
    #[serde(default)]
    pub logo_path: String,
    pub name: String,
    pub visible_config: serde_json::Value,
    pub image_watermark_config: serde_json::Value,
    pub invisible_config: serde_json::Value,
    pub token_values: serde_json::Value,
}

fn profile_version() -> u32 {
    1
}

impl WatermarkProfile {
    fn validate(&self) -> Result<(), String> {
        if self.version != 1 {
            return Err("Unsupported profile version.".into());
        }
        let visible: lumark_engine::VisibleConfig =
            serde_json::from_value(self.visible_config.clone())
                .map_err(|e| format!("Invalid visible settings: {e}"))?;
        let logo: lumark_engine::ImageWatermarkConfig =
            serde_json::from_value(self.image_watermark_config.clone())
                .map_err(|e| format!("Invalid logo settings: {e}"))?;
        lumark_engine::validation::visible(&visible)?;
        lumark_engine::validation::image(&logo)?;
        let hidden: super::batch::InvisibleWatermarkConfig =
            serde_json::from_value(self.invisible_config.clone())
                .map_err(|e| format!("Invalid hidden settings: {e}"))?;
        if !matches!(hidden.mode.as_str(), "embed" | "extract") {
            return Err("Invalid hidden mode.".into());
        }
        let tokens = self
            .token_values
            .as_object()
            .ok_or("Invalid token values.")?;
        for key in ["purpose", "platform", "name", "handle", "date"] {
            if !tokens.get(key).is_some_and(|v| v.is_string()) {
                return Err(format!("Invalid token: {key}"));
            }
        }
        Ok(())
    }
}

#[tauri::command]
pub fn save_profile(path: String, profile: WatermarkProfile) -> Result<(), String> {
    profile.validate()?;
    let json =
        serde_json::to_string_pretty(&profile).map_err(|e| format!("Serialize failed: {e}"))?;
    if json.len() > 1024 * 1024 {
        return Err("Profile exceeds the 1 MiB limit.".into());
    }
    let parent = std::path::Path::new(&path)
        .parent()
        .ok_or("Invalid profile path")?;
    let mut file = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
    file.write_all(json.as_bytes())
        .map_err(|e| format!("Write failed: {e}"))?;
    file.flush().map_err(|e| e.to_string())?;
    file.as_file().sync_all().map_err(|e| e.to_string())?;
    // The native save dialog has already confirmed replacement of this profile.
    file.persist(&path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn load_profile(path: String) -> Result<WatermarkProfile, String> {
    if std::fs::metadata(&path).map_err(|e| e.to_string())?.len() > 1024 * 1024 {
        return Err("Profile exceeds the 1 MiB limit.".into());
    }
    let data = std::fs::read_to_string(&path).map_err(|e| format!("Cannot read '{path}': {e}"))?;
    let profile: WatermarkProfile =
        serde_json::from_str(&data).map_err(|e| format!("Invalid profile JSON: {e}"))?;
    profile.validate()?;
    Ok(profile)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample() -> WatermarkProfile {
        serde_json::from_value(serde_json::json!({"name":"Example",
            "visibleConfig": lumark_engine::VisibleConfig::default(),
            "imageWatermarkConfig": lumark_engine::ImageWatermarkConfig::default(),
            "invisibleConfig":{"enabled":false,"mode":"embed","hiddenMarkText":""},
            "tokenValues":{"purpose":"","platform":"","name":"","handle":"","date":""}
        }))
        .unwrap()
    }
    #[test]
    fn legacy_profile_roundtrips_with_explicit_version_and_empty_logo() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir
            .path()
            .join("profile.json")
            .to_string_lossy()
            .into_owned();
        let profile = sample();
        assert_eq!(profile.version, 1);
        assert_eq!(profile.logo_path, "");
        save_profile(path.clone(), profile).unwrap();
        assert_eq!(load_profile(path).unwrap().version, 1);
    }
    #[test]
    fn invalid_save_does_not_truncate_an_existing_profile() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("profile.json");
        std::fs::write(&path, b"original").unwrap();
        let mut profile = sample();
        profile.visible_config["fontSize"] = serde_json::json!(10000000);
        assert!(save_profile(path.to_string_lossy().into_owned(), profile).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"original");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
    #[test]
    fn oversized_and_future_profiles_are_rejected() {
        let mut profile = sample();
        profile.version = 2;
        assert!(profile.validate().is_err());
        profile.version = 1;
        profile.name = "x".repeat(1024 * 1024);
        let dir = tempfile::tempdir().unwrap();
        assert!(save_profile(
            dir.path().join("big.json").to_string_lossy().into_owned(),
            profile
        )
        .is_err());
    }
}
