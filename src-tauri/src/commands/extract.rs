//! Tauri command: extract a hidden LSB watermark from an image.

use std::path::Path;

use lumark_engine::source;
use lumark_engine::steganography::lsb_extract;

#[tauri::command(async)]
pub fn extract_hidden_mark(image_path: String) -> Result<String, String> {
    let img = source::open(Path::new(&image_path))
        .map_err(|e| format!("Cannot open image: {e}"))?
        .image
        .into_rgba8();
    lsb_extract(&img)
}
