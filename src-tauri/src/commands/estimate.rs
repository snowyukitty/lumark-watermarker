//! Tauri command: estimate the output file size for one image at the
//! given format and quality, without writing to disk.

use lumark_engine::export::{encode_to_memory_size, OutputFormat};

#[tauri::command]
pub fn estimate_file_size(
    image_path: String,
    format: OutputFormat,
    quality: u32,
) -> Result<u64, String> {
    let img = image::open(&image_path)
        .map_err(|e| format!("Cannot open image: {e}"))?
        .to_rgba8();
    encode_to_memory_size(&img, format, quality)
}
