//! Tauri command: protect a batch of images and return one result per
//! image, in order.
//!
//! The work itself is `lumark_engine::batch`, shared with the CLI. This
//! file validates the request, reports progress over a Tauri channel so
//! the UI can show "n / total" without polling, and writes a `[lumark]`
//! log line per step to stderr.
//!
//! The command runs off the main thread. On the main thread a long batch
//! would freeze the window and hold back its own progress events.

use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};

use serde::Serialize;
use tauri::ipc::Channel;

use lumark_engine::batch::{Item, Job};
use lumark_engine::fonts::Fonts;
use lumark_engine::image_overlay::ImageWatermarkConfig;
use lumark_engine::{source, ExportConfig, VisibleConfig};

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvisibleWatermarkConfig {
    pub enabled: bool,
    pub mode: String,
    pub hidden_mark_text: String,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct BatchProgress {
    pub current: usize,
    pub total: usize,
    pub last_path: String,
    pub last_ok: bool,
}

/// Per-image result returned by `process_batch`. The frontend mirrors
/// the shape in `src/lib/types.ts::ProcessingResult`.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessingResult {
    pub source_path: String,
    pub output_path: String,
    pub success: bool,
    pub error: Option<String>,
}

fn log_line(msg: &str) {
    eprintln!("[lumark] {msg}");
}

/// `visible_overrides` maps an image path to the visible mark it gets
/// instead of `visible_config`.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub fn process_batch(
    image_paths: Vec<String>,
    visible_config: VisibleConfig,
    visible_overrides: HashMap<String, VisibleConfig>,
    image_watermark_config: ImageWatermarkConfig,
    image_watermark_path: Option<String>,
    invisible_config: InvisibleWatermarkConfig,
    export_config: ExportConfig,
    on_progress: Channel<BatchProgress>,
) -> Vec<ProcessingResult> {
    let request = BatchRequest {
        visible_config,
        visible_overrides,
        image_watermark_config,
        image_watermark_path,
        invisible_config,
        export_config,
    };
    log_line(&format!("batch of {} image(s) started", image_paths.len()));
    match request.run(&image_paths, |progress| {
        let _ = on_progress.send(progress);
    }) {
        Ok(results) => {
            let ok = results.iter().filter(|r| r.success).count();
            log_line(&format!("batch done: {ok}/{} succeeded", results.len()));
            results
        }
        Err(e) => {
            log_line(&format!("batch refused: {e}"));
            fail_all(&image_paths, &e)
        }
    }
}

struct BatchRequest {
    visible_config: VisibleConfig,
    visible_overrides: HashMap<String, VisibleConfig>,
    image_watermark_config: ImageWatermarkConfig,
    image_watermark_path: Option<String>,
    invisible_config: InvisibleWatermarkConfig,
    export_config: ExportConfig,
}

impl BatchRequest {
    /// Check everything that would fail for the whole batch, then run it.
    fn run(
        &self,
        image_paths: &[String],
        report: impl Fn(BatchProgress) + Sync,
    ) -> Result<Vec<ProcessingResult>, String> {
        let dir = self.export_config.output_dir.trim();
        if dir.is_empty() {
            return Err("Output directory is not selected.".into());
        }
        match std::fs::metadata(dir) {
            Ok(meta) if meta.is_dir() => {}
            Ok(_) => return Err(format!("Output path exists but is not a directory: {dir}")),
            Err(e) => return Err(format!("Output directory cannot be accessed: {dir} ({e})")),
        }

        let hidden = &self.invisible_config;
        let hidden_text = Some(hidden.hidden_mark_text.as_str())
            .filter(|text| hidden.enabled && hidden.mode == "embed" && !text.trim().is_empty());
        let logo_path = self
            .image_watermark_path
            .as_deref()
            .filter(|_| self.image_watermark_config.enabled);
        let has_text = |config: &VisibleConfig| !config.visible_mark_text.trim().is_empty();
        let marked = |path: &String| has_text(self.visible_for(path));
        if hidden_text.is_none() && logo_path.is_none() && !image_paths.iter().any(marked) {
            return Err(
                "No watermark configured. Add text, enable image overlay, or enable hidden mark."
                    .into(),
            );
        }

        let logo = logo_path
            .map(|path| {
                source::open_logo(Path::new(path))
                    .map_err(|e| format!("Cannot open overlay image: {e}"))
            })
            .transpose()?;
        let fonts = Fonts::load()?;
        let job = Job {
            fonts: &fonts,
            logo: logo.as_ref().map(|image| (image, &self.image_watermark_config)),
            hidden_text,
            export: &self.export_config,
        };

        let items: Vec<Item> = image_paths
            .iter()
            .map(|path| Item {
                path: Path::new(path),
                visible: self.visible_for(path),
            })
            .collect();
        let done = AtomicUsize::new(0);
        let results = job.run(&items, |i, result| {
            if let Err(e) = result {
                log_line(&format!("failed: {}: {e}", image_paths[i]));
            }
            report(BatchProgress {
                current: done.fetch_add(1, Ordering::Relaxed) + 1,
                total: image_paths.len(),
                last_path: image_paths[i].clone(),
                last_ok: result.is_ok(),
            });
        });

        Ok(image_paths
            .iter()
            .zip(results)
            .map(|(path, result)| ProcessingResult {
                source_path: path.clone(),
                success: result.is_ok(),
                error: result.as_ref().err().cloned(),
                output_path: result
                    .map(|p| p.to_string_lossy().into_owned())
                    .unwrap_or_default(),
            })
            .collect())
    }

    fn visible_for(&self, path: &str) -> &VisibleConfig {
        self.visible_overrides.get(path).unwrap_or(&self.visible_config)
    }
}

fn fail_all(image_paths: &[String], err: &str) -> Vec<ProcessingResult> {
    image_paths
        .iter()
        .map(|p| ProcessingResult {
            source_path: p.clone(),
            output_path: String::new(),
            success: false,
            error: Some(err.to_string()),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};
    use lumark_engine::export::{FilenameRule, OutputFormat};
    use lumark_engine::visible::WatermarkPosition;
    use std::path::PathBuf;
    use std::sync::Mutex;

    /// A fresh folder holding `source.png` and an empty `out` folder.
    fn workspace(name: &str) -> (PathBuf, String) {
        let dir = std::env::temp_dir().join("lumark-command-test").join(name);
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("out")).unwrap();
        let source = dir.join("source.png");
        RgbaImage::from_pixel(800, 600, Rgba([200, 200, 200, 255])).save(&source).unwrap();
        (dir, source.to_string_lossy().into_owned())
    }

    fn request(dir: &Path, text: &str) -> BatchRequest {
        BatchRequest {
            visible_config: VisibleConfig {
                visible_mark_text: text.into(),
                font_size: 40,
                color: "#ff0000".into(),
                opacity: 80,
                rotation: -15.0,
                margin: 24,
                ..Default::default()
            },
            visible_overrides: HashMap::new(),
            image_watermark_config: ImageWatermarkConfig::default(),
            image_watermark_path: None,
            invisible_config: InvisibleWatermarkConfig {
                enabled: false,
                mode: "embed".into(),
                hidden_mark_text: String::new(),
            },
            export_config: ExportConfig {
                output_dir: dir.join("out").to_string_lossy().into_owned(),
                format: OutputFormat::Png,
                quality: 92,
                preserve_exif: false,
                filename_rule: FilenameRule::OriginalLumark,
                filename_custom: String::new(),
            },
        }
    }

    #[test]
    fn writes_every_format_and_reports_progress() {
        let (dir, source) = workspace("formats");
        for format in [OutputFormat::Png, OutputFormat::Jpg, OutputFormat::Webp, OutputFormat::Pdf] {
            let mut request = request(&dir, "hello");
            request.export_config.format = format;
            let seen = Mutex::new(Vec::new());
            let results = request
                .run(std::slice::from_ref(&source), |p| seen.lock().unwrap().push((p.current, p.total, p.last_ok)))
                .unwrap();
            assert!(results[0].success, "{format:?}: {:?}", results[0].error);
            assert!(std::fs::metadata(&results[0].output_path).unwrap().len() > 200);
            assert_eq!(seen.into_inner().unwrap(), [(1, 1, true)]);
        }
    }

    #[test]
    fn refuses_a_missing_output_folder_and_an_empty_mark() {
        let (dir, source) = workspace("refuse");
        let paths = [source];
        let mut bad_folder = request(&dir, "x");
        bad_folder.export_config.output_dir = "Z:\\definitely\\does\\not\\exist".into();
        let err = bad_folder.run(&paths, |_| {}).unwrap_err();
        assert!(err.contains("Output directory"), "got: {err}");

        let err = request(&dir, "  ").run(&paths, |_| {}).unwrap_err();
        assert!(err.contains("No watermark"), "got: {err}");
    }

    #[test]
    fn a_logo_alone_is_enough() {
        let (dir, source) = workspace("logo");
        let logo = dir.join("logo.png");
        RgbaImage::from_pixel(50, 50, Rgba([255, 0, 0, 255])).save(&logo).unwrap();
        let mut request = request(&dir, "");
        request.image_watermark_path = Some(logo.to_string_lossy().into_owned());
        request.image_watermark_config = ImageWatermarkConfig {
            enabled: true,
            opacity: 100,
            scale: 100,
            position: WatermarkPosition::BottomRight,
            margin: 10,
        };
        let results = request.run(&[source], |_| {}).unwrap();
        let written = image::open(&results[0].output_path).unwrap().to_rgba8();
        assert_eq!(written.get_pixel(770, 570).0, [255, 0, 0, 255]);
    }

    #[test]
    fn an_override_changes_only_its_own_image() {
        let (dir, source) = workspace("override");
        let second = dir.join("second.png").to_string_lossy().into_owned();
        std::fs::copy(&source, &second).unwrap();
        let mut request = request(&dir, "same");
        let mut own = request.visible_config.clone();
        own.color = "#0000ff".into();
        request.visible_overrides.insert(second.clone(), own);
        let results = request.run(&[source, second], |_| {}).unwrap();
        let has_blue = |path: &str| {
            image::open(path).unwrap().to_rgba8().pixels().any(|p| p.0[2] > 230 && p.0[0] < 80)
        };
        assert!(!has_blue(&results[0].output_path));
        assert!(has_blue(&results[1].output_path));
    }
}
