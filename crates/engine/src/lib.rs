//! Lumark visible-watermark engine.
//!
//! Pure image processing — no Tauri / IPC / dialog calls here.
//! Commands in `src-tauri/src/commands/` glue this engine to
//! Tauri. The `engine-wasm` sibling crate wraps the same code
//! for the in-webview live preview via wasm-bindgen.
//!
//! `export.rs` is native-only (uses `std::fs` and `chrono` for
//! filename / file I/O concerns); WASM consumers don't need it.

pub mod fonts;
pub mod image_overlay;
pub mod steganography;
pub mod validation;
pub mod visible;

#[cfg(not(target_arch = "wasm32"))]
pub mod export;

pub use image_overlay::ImageWatermarkConfig;
pub use visible::{VisibleConfig, WatermarkPosition};

#[cfg(not(target_arch = "wasm32"))]
pub use export::{ExportConfig, FilenameRule, OutputFormat};
