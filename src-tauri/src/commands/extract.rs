//! Tauri command: extract a hidden LSB watermark from an image.

use lumark_engine::steganography::lsb_extract;

#[tauri::command]
pub fn extract_hidden_mark(image_path: String) -> Result<String, String> {
    let img = image::open(&image_path)
        .map_err(|e| format!("Cannot open image: {e}"))?
        .to_rgba8();
    lsb_extract(&img)
}
