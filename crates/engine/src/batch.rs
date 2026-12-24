//! Protecting a batch of files. The desktop app and the CLI share this.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use image::RgbaImage;

use crate::color::PhotoSpace;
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

/// The error for a picture that would be written without any mark.
pub const NO_MARK: &str = "This picture has no watermark.";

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
        // An unprotected copy must never count as a success.
        let logo = self.logo.filter(|(_, config)| config.enabled && config.opacity > 0);
        if !item.visible.draws() && logo.is_none() && self.hidden_text.is_none() {
            return Err(NO_MARK.into());
        }

        let mut source = source::open(item.path)
            .map_err(|e| format!("Could not open source image: {e}"))?;
        let mut canvas = source.image.into_rgba8();
        let tone = (item.visible.ink == InkMode::Auto).then(|| ToneMap::from_image(&canvas));
        let draw = |canvas: &mut RgbaImage| {
            draw_marks(canvas, item.visible, logo, self.fonts, tone.as_ref())
        };
        let drawn = match source.icc.as_deref().and_then(PhotoSpace::new) {
            None => draw(&mut canvas)?,
            Some(space) => {
                let mut marked = space.to_srgb(&canvas)?;
                let drawn = draw(&mut marked)?;
                if self.format() == OutputFormat::Pdf {
                    // The PDF writer cannot attach a profile.
                    canvas = marked;
                    source.icc = None;
                } else {
                    space.take_over(&mut canvas, &marked)?;
                }
                drawn
            }
        };
        // A mark may also lie completely outside the picture.
        if !drawn && self.hidden_text.is_none() {
            return Err(NO_MARK.into());
        }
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
    use moxcms::{ColorProfile, ToneReprCurve};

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
    fn a_picture_without_a_mark_is_a_failure_and_writes_nothing() {
        let dir = folder("unmarked");
        let path = picture(dir.join("a.png"), 128);
        let fonts = Fonts::load().unwrap();
        let export = export(&dir);
        let good = mark("Mark");
        let empty = [
            mark(" \n"),
            mark("\u{200B}\u{FE0F}"),
            VisibleConfig { opacity: 0, ..mark("Mark") },
            VisibleConfig {
                position: WatermarkPosition::Custom { x: 3.0, y: 0.5 },
                ..mark("Mark")
            },
        ];
        let items: Vec<Item> = std::iter::once(&good)
            .chain(&empty)
            .map(|visible| Item { path: &path, visible })
            .collect();
        let job = Job { fonts: &fonts, logo: None, hidden_text: None, export: &export };
        let results = job.run(&items, |_, _| {});
        assert!(results[0].is_ok());
        for result in &results[1..] {
            assert_eq!(result.as_ref().unwrap_err(), NO_MARK);
        }
        assert_eq!(std::fs::read_dir(dir.join("out")).unwrap().count(), 1);
    }

    #[test]
    fn existing_files_are_never_replaced() {
        let dir = folder("existing");
        let path = picture(dir.join("out/a.png"), 128);
        // Another original that is not part of this batch.
        let other = picture(dir.join("out/a_lumark.png"), 7);
        let before = std::fs::read(&other).unwrap();

        let fonts = Fonts::load().unwrap();
        let export = export(&dir);
        let visible = mark("Mark");
        let job = Job { fonts: &fonts, logo: None, hidden_text: None, export: &export };
        for expected in ["a_lumark (2).png", "a_lumark (3).png"] {
            let results = job.run(&[Item { path: &path, visible: &visible }], |_, _| {});
            assert_eq!(results[0].as_ref().unwrap().file_name().unwrap(), expected);
        }
        assert_eq!(std::fs::read(&other).unwrap(), before);
    }

    #[test]
    fn a_wide_gamut_picture_shows_the_chosen_colour() {
        let dir = folder("p3");
        let profile = ColorProfile::new_display_p3().encode().unwrap();
        let path = dir.join("p3.png");
        let grey = RgbaImage::from_pixel(300, 200, Rgba([128, 128, 128, 255]));
        encode_to_path(&grey, &path, OutputFormat::Png, 90, Some(&profile)).unwrap();

        let fonts = Fonts::load().unwrap();
        let visible = VisibleConfig { ink: InkMode::Fixed, color: "#E02020".into(), ..mark("MMM") };
        let logo = RgbaImage::from_pixel(100, 100, Rgba([0xE0, 0x20, 0x20, 255]));
        let overlay = ImageWatermarkConfig {
            enabled: true,
            opacity: 100,
            position: WatermarkPosition::TopLeft,
            margin: 0,
            ..Default::default()
        };
        for format in [OutputFormat::Png, OutputFormat::Webp] {
            let export = ExportConfig { format, ..export(&dir) };
            let job = Job { fonts: &fonts, logo: Some((&logo, &overlay)), hidden_text: None, export: &export };
            let out = job.run(&[Item { path: &path, visible: &visible }], |_, _| {}).remove(0).unwrap();

            // Look at the file the way a colour-managed viewer does.
            let written = source::open(&out).unwrap();
            let plain = written.image.into_rgba8();
            let space = PhotoSpace::new(&written.icc.expect("keeps its profile")).unwrap();
            let seen = space.to_srgb(&plain).unwrap();
            let red = |image: &RgbaImage| {
                image
                    .enumerate_pixels()
                    .filter(|(x, y, p)| (*x > 25 || *y > 25) && p.0.iter().zip([0xE0u8, 0x20, 0x20]).all(|(a, b)| a.abs_diff(b) <= 3))
                    .count()
            };
            assert!(red(&seen) > 200, "{format:?}: text shows as chosen");
            assert_eq!(red(&plain), 0, "{format:?}: the stored numbers differ from sRGB");
            assert!(seen.get_pixel(5, 5).0[0].abs_diff(0xE0) <= 3, "{format:?}: logo");
        }
    }

    /// The preview draws on an sRGB canvas. Half transparent marks must
    /// come out the same on photos with another tone curve or gamut.
    #[test]
    fn transparent_marks_look_like_the_preview_in_every_profile() {
        let dir = folder("blend");
        let mut linear = ColorProfile::new_srgb();
        for curve in [&mut linear.red_trc, &mut linear.green_trc, &mut linear.blue_trc] {
            *curve = Some(ToneReprCurve::Lut(Vec::new()));
        }
        let profiles = [("p3", ColorProfile::new_display_p3()), ("linear", linear)];
        let fonts = Fonts::load().unwrap();
        let visible = VisibleConfig {
            ink: InkMode::Fixed,
            color: "#FFFFFF".into(),
            opacity: 50,
            stroke_width: 6,
            stroke_color: "#2040E0".into(),
            stroke_opacity: 50,
            ..mark("MMM")
        };
        let logo = RgbaImage::from_pixel(80, 80, Rgba([0xE0, 0x20, 0x20, 255]));
        let overlay = ImageWatermarkConfig {
            enabled: true,
            opacity: 50,
            position: WatermarkPosition::TopLeft,
            margin: 0,
            ..Default::default()
        };
        for (name, profile) in profiles {
            let icc = profile.encode().unwrap();
            let space = PhotoSpace::new(&icc).unwrap();
            let path = dir.join(format!("{name}.png"));
            let photo = RgbaImage::from_fn(300, 200, |x, _| {
                if x < 150 { Rgba([0, 0, 0, 255]) } else { Rgba([30, 200, 90, 255]) }
            });
            encode_to_path(&photo, &path, OutputFormat::Png, 90, Some(&icc)).unwrap();

            let mut preview = space.to_srgb(&photo).unwrap();
            let untouched = preview.clone();
            let logo = Some((&logo, &overlay));
            assert!(draw_marks(&mut preview, &visible, logo, &fonts, None).unwrap());

            let export = export(&dir);
            let job = Job { fonts: &fonts, logo, hidden_text: None, export: &export };
            let out = job.run(&[Item { path: &path, visible: &visible }], |_, _| {}).remove(0);
            let written = source::open(&out.unwrap()).unwrap().image.into_rgba8();
            let seen = space.to_srgb(&written).unwrap();
            for (x, y, pixel) in preview.enumerate_pixels() {
                if pixel == untouched.get_pixel(x, y) {
                    assert_eq!(written.get_pixel(x, y), photo.get_pixel(x, y), "{name} {x},{y}");
                    continue;
                }
                // Eight bits are coarse in the shadows, linear ones more so.
                let allowed = |c: u8| match (name, c) {
                    ("linear", ..100) => 13,
                    (_, ..32) => 8,
                    _ => 4,
                };
                let close = |(a, b): (&u8, &u8)| a.abs_diff(*b) <= allowed(*a);
                let other = seen.get_pixel(x, y);
                assert!(pixel.0.iter().zip(&other.0).all(close), "{name} {pixel:?} {other:?}");
            }
        }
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
