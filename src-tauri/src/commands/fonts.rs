//! Tauri commands for optional runtime fonts.
//!
//! The optional Inter Bold drop-in is read once at app startup and
//! cached in Tauri managed state. Both native export (batch.rs) and
//! the WASM preview (via this command) read from the same cache, so
//! a user who drops in Inter-Bold.ttf mid-session gets consistent
//! "restart required" behaviour on both paths.

use std::sync::Arc;

/// Cached optional Latin bold font bytes, loaded once at startup.
#[derive(Default)]
pub struct BoldFontCache(pub Option<Arc<Vec<u8>>>);

/// Load the optional bold font once and store in managed state.
/// Call this in Tauri `setup()`.
pub fn init_bold_font_cache() -> BoldFontCache {
    let bytes = lumark_engine::fonts::load_optional_latin_bold_bytes();
    BoldFontCache(bytes.map(Arc::new))
}

#[tauri::command]
pub fn load_optional_latin_bold_font(
    cache: tauri::State<'_, BoldFontCache>,
) -> Option<Vec<u8>> {
    cache.0.as_ref().map(|arc| arc.as_ref().clone())
}
