//! Tauri command: estimate the output file size for one image at the
//! given format and quality, without writing to disk.

use std::path::Path;

use lumark_engine::export::{encode, OutputFormat};
use lumark_engine::source;

#[tauri::command(async)]
pub fn estimate_file_size(
    image_path: String,
    format: OutputFormat,
    quality: u32,
) -> Result<u64, String> {
    let source = source::open(Path::new(&image_path))
        .map_err(|e| format!("Cannot open image: {e}"))?;
    let bytes = encode(&source.image.into_rgba8(), format, quality, source.icc.as_deref())?;
    Ok(bytes.len() as u64)
}
