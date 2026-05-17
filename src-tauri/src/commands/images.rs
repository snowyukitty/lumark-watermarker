use serde::Serialize;
use std::fs;
use std::path::Path;

/// Image metadata returned to the frontend.
/// Uses imagePath (not imageId) per v0.1 convention.
/// No base64 image data — frontend uses convertFileSrc() for display.
#[derive(Debug, Serialize)]
pub struct ImageItem {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub width: u32,
    pub height: u32,
    pub status: String,
}

/// Load images from filesystem paths.
/// Returns metadata only: path, name, file size, dimensions.
#[tauri::command]
pub fn load_images(paths: Vec<String>) -> Result<Vec<ImageItem>, String> {
    let mut items = Vec::new();

    for path_str in &paths {
        let path = Path::new(path_str);

        // Get file metadata
        let meta = fs::metadata(path)
            .map_err(|e| format!("Failed to read file '{}': {}", path_str, e))?;

        let name = path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| "unknown".to_string());

        let size = meta.len();

        // Get image dimensions using the image crate
        let (width, height) = match image::image_dimensions(path) {
            Ok(dims) => dims,
            Err(e) => {
                // Skip files that aren't valid images
                eprintln!("Skipping '{}': {}", path_str, e);
                continue;
            }
        };

        items.push(ImageItem {
            path: path_str.clone(),
            name,
            size,
            width,
            height,
            status: "pending".to_string(),
        });
    }

    Ok(items)
}
