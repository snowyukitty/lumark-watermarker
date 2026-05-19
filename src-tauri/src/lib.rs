mod commands;

use commands::{batch, fonts, images, live_preview, preset_previews, reveal, visible_watermark};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(live_preview::LivePreviewState::default())
        .invoke_handler(tauri::generate_handler![
            images::load_images,
            visible_watermark::apply_visible_watermark,
            batch::process_batch,
            reveal::reveal_in_os,
            preset_previews::render_preset_preview,
            live_preview::render_live_preview,
            fonts::load_optional_latin_bold_font,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lumark");
}
