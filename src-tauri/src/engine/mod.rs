//! Lumark visible-watermark engine.
//!
//! Pure image processing — no Tauri / IPC / dialog calls here.
//! Commands in `src/commands/` glue this engine to Tauri.

pub mod fonts;
pub mod visible;
pub mod export;

pub use visible::{VisibleConfig, WatermarkPosition};
pub use export::{ExportConfig, FilenameRule, OutputFormat};
