//! Cache management commands — report size and clear cached previews.

use std::fs;
use std::path::Path;

use serde::Serialize;
use tauri::{AppHandle, Manager};

const CACHE_SUBDIRS: &[&str] = &["thumbnails", "previews", "preset-previews"];

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheInfo {
    pub path: String,
    pub size_bytes: u64,
    pub file_count: u64,
}

fn dir_size(path: &Path) -> (u64, u64) {
    let mut total_bytes = 0u64;
    let mut total_files = 0u64;
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    total_bytes += meta.len();
                    total_files += 1;
                } else if meta.is_dir() {
                    let (b, f) = dir_size(&entry.path());
                    total_bytes += b;
                    total_files += f;
                }
            }
        }
    }
    (total_bytes, total_files)
}

#[tauri::command]
pub fn cache_info(app: AppHandle) -> Result<CacheInfo, String> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Could not resolve app cache dir: {e}"))?;

    let mut size_bytes = 0u64;
    let mut file_count = 0u64;
    for sub in CACHE_SUBDIRS {
        let dir = base.join(sub);
        if dir.exists() {
            let (b, f) = dir_size(&dir);
            size_bytes += b;
            file_count += f;
        }
    }

    Ok(CacheInfo {
        path: base.to_string_lossy().into_owned(),
        size_bytes,
        file_count,
    })
}

#[tauri::command]
pub fn clear_cache(app: AppHandle) -> Result<u64, String> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|e| format!("Could not resolve app cache dir: {e}"))?;

    let mut freed = 0u64;
    for sub in CACHE_SUBDIRS {
        let dir = base.join(sub);
        if !dir.exists() {
            continue;
        }
        let entries = fs::read_dir(&dir)
            .map_err(|e| format!("Could not read '{}': {e}", dir.display()))?;
        for entry in entries.flatten() {
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    freed += meta.len();
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
    }
    Ok(freed)
}
