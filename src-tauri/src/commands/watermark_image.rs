//! Tauri command: load a watermark overlay image from disk and
//! return its decoded RGBA bytes + dimensions. The frontend sends
//! these to the WASM engine so the preview pipeline can composite
//! the overlay without IPC on every frame.

use serde::Serialize;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WatermarkImageBytes {
    pub rgba: Vec<u8>,
    pub width: u32,
    pub height: u32,
    pub original_width: u32,
    pub original_height: u32,
}

#[tauri::command]
pub fn load_watermark_image_bytes(path: String) -> Result<WatermarkImageBytes, String> {
    let img = image::open(&path).map_err(|e| format!("Cannot open overlay image: {e}"))?;
    let rgba = img.to_rgba8();
    let (w, h) = (rgba.width(), rgba.height());

    // Clamp oversized logos to 2000×2000 to protect WASM memory.
    let max_side = 2000u32;
    let rgba = if w > max_side || h > max_side {
        let scale = (max_side as f32) / (w.max(h) as f32);
        let new_w = ((w as f32) * scale).round().max(1.0) as u32;
        let new_h = ((h as f32) * scale).round().max(1.0) as u32;
        image::imageops::resize(&rgba, new_w, new_h, image::imageops::FilterType::Lanczos3)
    } else {
        rgba
    };

    Ok(WatermarkImageBytes {
        original_width: w,
        original_height: h,
        width: rgba.width(),
        height: rgba.height(),
        rgba: rgba.into_raw(),
    })
}
