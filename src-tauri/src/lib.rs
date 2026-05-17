mod commands;

use commands::images;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            images::load_images,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lumark");
}
