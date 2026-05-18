//! `reveal_in_os` Tauri command — open a path in the host file
//! manager.
//!
//! Windows: `explorer` (or `explorer /select,` if the path is a file)
//! macOS:   `open` (or `open -R` to reveal a file)
//! Linux:   `xdg-open` on the parent folder
//!
//! Deliberately a tiny shell-out rather than a Tauri plugin: the
//! caller always passes a path the user has chosen via the file
//! dialog or that the engine itself just wrote, so the path is
//! already trusted.

use std::path::Path;
use std::process::Command;

#[tauri::command]
pub fn reveal_in_os(path: String) -> Result<(), String> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err(format!("Path does not exist: {}", path));
    }
    let is_file = target.is_file();

    #[cfg(target_os = "windows")]
    {
        if is_file {
            Command::new("explorer")
                .arg(format!("/select,{}", path))
                .spawn()
                .map_err(|e| format!("Failed to launch explorer: {e}"))?;
        } else {
            Command::new("explorer")
                .arg(&path)
                .spawn()
                .map_err(|e| format!("Failed to launch explorer: {e}"))?;
        }
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        let mut cmd = Command::new("open");
        if is_file {
            cmd.arg("-R");
        }
        cmd.arg(&path)
            .spawn()
            .map_err(|e| format!("Failed to launch open: {e}"))?;
        return Ok(());
    }

    #[cfg(target_os = "linux")]
    {
        let target_for_xdg = if is_file {
            target.parent().unwrap_or(target).to_path_buf()
        } else {
            target.to_path_buf()
        };
        Command::new("xdg-open")
            .arg(target_for_xdg)
            .spawn()
            .map_err(|e| format!("Failed to launch xdg-open: {e}"))?;
        return Ok(());
    }

    #[allow(unreachable_code)]
    {
        let _ = is_file;
        Err("Unsupported operating system".to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reveal_in_os_reports_missing_path() {
        let err = reveal_in_os("Z:\\definitely\\not\\here".to_string()).unwrap_err();
        assert!(err.contains("does not exist"));
    }
}
