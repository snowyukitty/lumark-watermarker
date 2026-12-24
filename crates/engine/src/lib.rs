//! Lumark visible-watermark engine.
//!
//! Pure image processing — no Tauri / IPC / dialog calls here.
//! Commands in `src-tauri/src/commands/` glue this engine to
//! Tauri. The `engine-wasm` sibling crate wraps the same code
//! for the in-webview live preview via wasm-bindgen.
//!
//! `batch.rs`, `color.rs`, `export.rs` and `source.rs` are native-only:
//! they read and write files. WASM consumers don't need them.

pub mod compose;
pub mod fonts;
pub mod image_overlay;
mod mask;
pub mod steganography;
mod text;
pub mod tone;
pub mod visible;

#[cfg(not(target_arch = "wasm32"))]
pub mod export;
#[cfg(not(target_arch = "wasm32"))]
pub mod source;
#[cfg(not(target_arch = "wasm32"))]
pub mod batch;
#[cfg(not(target_arch = "wasm32"))]
mod color;

pub use image_overlay::ImageWatermarkConfig;
pub use tone::ToneMap;
pub use visible::{InkMode, VisibleConfig, WatermarkPosition};

#[cfg(not(target_arch = "wasm32"))]
pub use export::{ExportConfig, FilenameRule, OutputFormat};
