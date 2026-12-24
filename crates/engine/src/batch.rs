//! Protecting a batch of files. The desktop app and the CLI share this.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use image::RgbaImage;

use crate::compose::draw_marks;
use crate::export::{build_output_path, encode_to_path, ExportConfig, OutputFormat, OutputPlan};
use crate::fonts::Fonts;
use crate::image_overlay::ImageWatermarkConfig;
use crate::steganography::lsb_embed;
use crate::visible::VisibleConfig;
use crate::{source, InkMode, ToneMap};

/// Memory the batch may use for decoded pictures, which decides how many
/// it works on at once.
const PIXEL_BUDGET_BYTES: u64 = 1_500_000_000;

/// What to do to every picture.
pub struct Job<'a> {
    pub fonts: &'a Fonts,
    pub logo: Option<(&'a RgbaImage, &'a ImageWatermarkConfig)>,
    pub hidden_text: Option<&'a str>,
    pub export: &'a ExportConfig,
}

/// One picture and the visible mark it gets.
pub struct Item<'a> {
    pub path: &'a Path,
    pub visible: &'a VisibleConfig,
}

impl Job<'_> {
    /// The format really written: a hidden mark only survives in PNG.
    pub fn format(&self) -> OutputFormat {
        if self.hidden_text.is_some() {
            OutputFormat::Png
        } else {
            self.export.format
        }
    }

    /// Protect every item and return one result per item, in order.
    /// A failure affects only its own picture. `on_done` runs after each
    /// picture with its index and result, possibly from several threads.
    pub fn run(
        &self,
        items: &[Item],
        on_done: impl Fn(usize, &Result<PathBuf, String>) + Sync,
    ) -> Vec<Result<PathBuf, String>> {
        // Names are settled up front, in order, so they do not depend on
        // which picture finishes first.
        let mut plan = OutputPlan::new(items.iter().map(|item| item.path));
        let outputs: Vec<Result<PathBuf, String>> = items
            .iter()
            .map(|item| {
                build_output_path(item.path, self.export, self.format()).map(|p| plan.claim(p))
            })
            .collect();

        let next = AtomicUsize::new(0);
        let results: Vec<Mutex<Option<Result<PathBuf, String>>>> =
            items.iter().map(|_| Mutex::new(None)).collect();
        std::thread::scope(|scope| {
            for _ in 0..worker_count(items.iter().map(|item| item.path)) {
                scope.spawn(|| loop {
                    let i = next.fetch_add(1, Ordering::Relaxed);
                    let Some(item) = items.get(i) else { break };
                    let result = outputs[i].clone().and_then(|output| {
                        // A decoder that panics on a broken file must not
                        // take the rest of the batch down.
                        std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                            self.protect(item, &output)
                        }))
                        .unwrap_or_else(|_| Err("Internal error while processing".into()))
                        .map(|()| output)
                    });
                    on_done(i, &result);
                    *results[i].lock().unwrap() = Some(result);
                });
            }
        });
        results
            .into_iter()
            .map(|slot| slot.into_inner().unwrap().expect("every item was processed"))
            .collect()
    }

    fn protect(&self, item: &Item, output: &Path) -> Result<(), String> {
        let source = source::open(item.path)
            .map_err(|e| format!("Could not open source image: {e}"))?;
        let mut canvas = source.image.into_rgba8();
        let tone = (item.visible.ink == InkMode::Auto).then(|| ToneMap::from_image(&canvas));
        draw_marks(&mut canvas, item.visible, self.logo, self.fonts, tone.as_ref())?;
        if let Some(text) = self.hidden_text {
            lsb_embed(&mut canvas, text).map_err(|e| format!("Hidden mark failed: {e}"))?;
        }
        encode_to_path(
            &canvas,
            output,
            self.format(),
            self.export.quality,
            source.icc.as_deref(),
        )
    }
}

/// How many pictures to work on at once: half the processor, at most
/// four, and fewer when the pictures are very large.
pub fn worker_count<'a>(paths: impl Iterator<Item = &'a Path>) -> usize {
    let mut count = 0;
    let mut largest = 0;
    for path in paths {
        count += 1;
        if let Ok((w, h)) = source::dimensions(path) {
            largest = largest.max(w as u64 * h as u64);
        }
    }
    // Decoded source, RGBA canvas and encoder input overlap in memory.
    let per_picture = (largest * 12).max(1);
    let by_memory = (PIXEL_BUDGET_BYTES / per_picture).max(1) as usize;
    let cores = std::thread::available_parallelism().map_or(1, |n| n.get());
    (cores / 2).clamp(1, 4).min(by_memory).min(count).max(1)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::export::FilenameRule;
    use crate::visible::WatermarkPosition;
    use image::Rgba;

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join("lumark-batch").join(name);
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("out")).unwrap();
        dir
    }

    fn export(dir: &Path) -> ExportConfig {
        ExportConfig {
            output_dir: dir.join("out").to_string_lossy().into_owned(),
            format: OutputFormat::Png,
            quality: 90,
            preserve_exif: false,
            filename_rule: FilenameRule::OriginalLumark,
            filename_custom: String::new(),
        }
    }

    fn mark(text: &str) -> VisibleConfig {
        VisibleConfig {
            visible_mark_text: text.into(),
            font_size: 120,
            ink: InkMode::Auto,
            position: WatermarkPosition::Center,
            ..Default::default()
        }
    }

    fn picture(path: PathBuf, value: u8) -> PathBuf {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        RgbaImage::from_pixel(300, 200, Rgba([value, value, value, 255])).save(&path).unwrap();
        path
    }

    #[test]
    fn a_mixed_batch_keeps_order_names_and_readable_marks() {
        let dir = folder("mixed");
        // Two folders use the same file name, and one file is broken.
        let night = picture(dir.join("one/IMG_1.png"), 15);
        let snow = picture(dir.join("two/IMG_1.png"), 245);
        let broken = dir.join("broken.png");
        std::fs::write(&broken, b"not a picture").unwrap();

        let fonts = Fonts::load().unwrap();
        let export = export(&dir);
        let (auto, plain) = (mark("Mark"), VisibleConfig { ink: InkMode::Fixed, color: "#ff0000".into(), ..mark("Red") });
        let items = [
            Item { path: &night, visible: &auto },
            Item { path: &broken, visible: &auto },
            Item { path: &snow, visible: &auto },
            Item { path: &night, visible: &plain },
        ];
        let done = AtomicUsize::new(0);
        let job = Job { fonts: &fonts, logo: None, hidden_text: None, export: &export };
        let results = job.run(&items, |_, _| {
            done.fetch_add(1, Ordering::Relaxed);
        });

        assert_eq!(done.into_inner(), 4);
        let names: Vec<_> = results
            .iter()
            .map(|r| r.as_ref().map(|p| p.file_name().unwrap().to_string_lossy().into_owned()).ok())
            .collect();
        assert_eq!(names[0].as_deref(), Some("IMG_1_lumark.png"));
        assert_eq!(names[1], None);
        assert_eq!(names[2].as_deref(), Some("IMG_1_lumark (2).png"));
        assert_eq!(names[3].as_deref(), Some("IMG_1_lumark (3).png"));

        let open = |i: usize| image::open(results[i].as_ref().unwrap()).unwrap().to_rgba8();
        assert!(open(0).pixels().any(|p| p.0[0] > 240), "light mark on the night shot");
        assert!(open(2).pixels().any(|p| p.0[0] < 40), "dark mark on the snow");
        assert!(open(3).pixels().any(|p| p.0[0] > 200 && p.0[1] < 40), "own mark for this item");
    }

    #[test]
    fn a_hidden_mark_forces_png() {
        let dir = folder("hidden");
        let path = picture(dir.join("a.png"), 128);
        let fonts = Fonts::load().unwrap();
        let export = ExportConfig { format: OutputFormat::Jpg, ..export(&dir) };
        let visible = VisibleConfig::default();
        let job = Job { fonts: &fonts, logo: None, hidden_text: Some("id:42"), export: &export };
        let results = job.run(&[Item { path: &path, visible: &visible }], |_, _| {});
        let out = results[0].as_ref().unwrap();
        assert_eq!(out.extension().unwrap(), "png");
        let written = image::open(out).unwrap().to_rgba8();
        assert_eq!(crate::steganography::lsb_extract(&written).unwrap(), "id:42");
    }
}
