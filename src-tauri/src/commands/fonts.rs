//! Tauri commands for optional runtime fonts.
//!
//! B.8 keeps preview and export on one renderer. Native export can read
//! an optional `Inter-Bold.ttf` drop-in directly from the resources
//! folder, but the WASM preview cannot access the filesystem. This
//! command bridges that one-time startup gap by returning the same
//! validated font bytes to the webview so WASM and native stay in sync.

#[tauri::command]
pub fn load_optional_latin_bold_font() -> Option<Vec<u8>> {
    lumark_engine::fonts::load_optional_latin_bold_bytes()
}
