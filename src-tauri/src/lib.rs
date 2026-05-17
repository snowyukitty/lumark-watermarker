mod commands;
pub mod engine;

use commands::{batch, images, visible_watermark};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            images::load_images,
            visible_watermark::apply_visible_watermark,
            batch::process_batch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lumark");
}
