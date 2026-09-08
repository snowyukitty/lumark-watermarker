mod commands;

use commands::{
    batch, cache, estimate, extract, fonts, images, preset_previews, profiles, reveal,
    watermark_image,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let bold_cache = fonts::init_bold_font_cache();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(bold_cache)
        .invoke_handler(tauri::generate_handler![
            images::load_images,
            batch::process_batch,
            reveal::reveal_in_os,
            preset_previews::render_preset_preview,
            fonts::load_optional_latin_bold_font,
            cache::cache_info,
            cache::clear_cache,
            watermark_image::load_watermark_image_bytes,
            extract::extract_hidden_mark,
            profiles::save_profile,
            profiles::load_profile,
            estimate::estimate_file_size,
            commands::plan::plan_export,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Lumark");
}
