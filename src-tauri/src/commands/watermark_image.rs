//! Tauri command: load a watermark overlay image from disk and
//! return its decoded RGBA bytes + dimensions. The frontend sends
//! these to the WASM engine so the preview pipeline can composite
//! the overlay without IPC on every frame.

use std::path::Path;

use lumark_engine::source;
use serde::Serialize;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatermarkImageBytes {
    pub rgba: Vec<u8>,
    pub width: u32,
    pub height: u32,
}

#[tauri::command(async)]
pub fn load_watermark_image_bytes(path: String) -> Result<WatermarkImageBytes, String> {
    // The export opens the logo through the same function, so an
    // oversized logo shrinks to the same pixels on both sides.
    let rgba = source::open_logo(Path::new(&path))
        .map_err(|e| format!("Cannot open overlay image: {e}"))?;
    Ok(WatermarkImageBytes {
        width: rgba.width(),
        height: rgba.height(),
        rgba: rgba.into_raw(),
    })
}
