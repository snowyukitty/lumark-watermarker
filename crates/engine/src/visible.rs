//! Visible text watermark renderer.
//!
//! Pure image manipulation. The renderer takes a `DynamicImage`, a
//! `VisibleConfig`, and a font, and returns a new RGBA image with the
//! watermark drawn on top. No filesystem, no Tauri, no IPC.
//!
//! ## Preview/export contract
//!
//! Since B.8, this renderer is the single source of truth for BOTH the
//! editor preview and the export path:
//!
//! - native Tauri commands call this function for full-resolution export.
//! - the webview compiles this crate to WASM and calls this function from
//!   `PreviewCanvas.tsx` for live Canvas2D preview.
//!
//! There is no CSS watermark overlay and no second renderer to keep in
//! sync. The rules below define the output of this renderer so both
//! targets stay predictable:
//!
//! 1. `font_size` and `margin` are *not* absolute pixels — they are
//!    interpreted as "px at a 1000-px-short-edge reference image" and
//!    scaled by `scale_to_image()` against the render buffer's shorter
//!    edge. The WASM preview renders a clamped lower-resolution buffer;
//!    export renders the original full-resolution source. Same config,
//!    same proportional result.
//!    Cross-stack evidence: ImageMagick's `%[fx:min(w,h)*N/100]`,
//!    Lightroom's "Proportional" size slider, every PIL watermark recipe.
//!
//! 2. `rotation` turns the text around its own centre. Corners may
//!    overflow the position cell.
//!
//! 3. **The colour is exactly the colour.** Fill, outline and contrast
//!    edge never overlap: the outline is cut away under the glyphs, so a
//!    translucent fill shows the picture through it and nothing else. An
//!    earlier drop shadow lay under the fill and tinted it, which users
//!    reported as "the colour is wrong".
//!
//! 4. **No word wrap.** Text is split only at literal `\n`. Long
//!    single-line text that exceeds the image width is rendered as
//!    one overflowing line. If the user wants the text to break, they
//!    type `\n` (Enter) at the break point. The contract is honest: you
//!    see what you get, including overflow.
//!
//! 5. **No position clamping for overflow.** `compute_position`
//!    returns the raw origin even when the text is wider or taller
//!    than the image. For centered positions this means the text
//!    extends past both image edges equally. A previous version did
//!    `(x.max(0), y.max(0))` which silently shifted overflowing
//!    centered text to the left edge, lying to the user about where
//!    their watermark would actually sit. Compositing clips
//!    out-of-bounds pixels, so negative origins are safe.
//!
//! 6. **Line spacing = font height (1.0 multiplier).** Each
//!    successive line is drawn `scale.y` pixels below the previous
//!    line's top edge. A previous CSS-overlay preview used `1.2`, so
//!    multi-line text was spaced 20 % further apart in preview than in
//!    export. If the multiplier is revisited as a design choice, this
//!    renderer is the single place to change it.
//!
//! 7. **Per-line horizontal alignment matches the chosen anchor.**
//!    [`crate::text`] aligns each line within the text block:
//!    *Left positions left-align each line to `origin_x`, *Right
//!    positions right-align each line to `origin_x + text_w`, and
//!    *Center positions center each line within `text_w`. A previous
//!    CSS-overlay preview used `text-align: center` uniformly, breaking
//!    parity for multi-line text with varying line widths at *Left /
//!    *Right anchors.
//!
//! 8. **Automatic ink is decided from the original file.** See
//!    [`crate::tone`]. The preview receives the same [`ToneMap`] the
//!    export computes, so both make the same choice.
//!
//! 9. **Nothing is a fixed number of pixels.** Layout happens in
//!    reference units and is multiplied by one scale factor at the end.

use image::{DynamicImage, Rgba, RgbaImage};
use serde::{Deserialize, Serialize};

use crate::fonts::{is_ignorable, Fonts, Typeface};
use crate::mask::{rotated_half_extents, sin_cos, Mask, Turn};
use crate::text::{Align, TextBlock};
use crate::tone::{Area, Ink, ToneMap};

/// The reference short-edge length the slider's font-size / margin values
/// are anchored to. The WASM preview calls this same function, so no
/// frontend duplicate of this constant is needed.
pub const REFERENCE_EDGE: f32 = 1000.0;

pub fn scale_to_image(slider: u32, image_w: u32, image_h: u32) -> u32 {
    let short = image_w.min(image_h) as f32;
    let scaled = (slider as f32) * (short / REFERENCE_EDGE);
    scaled.round().max(1.0) as u32
}

/// Nine-grid placement OR a free Custom anchor.
///
/// Custom { x, y } encodes fractional coordinates in [0,1] where
/// the text block's CENTER lands. Drag-to-position in the preview
/// emits this variant. Margin is ignored for Custom anchors — the
/// user has already chosen the exact spot.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum WatermarkPosition {
    TopLeft,
    TopCenter,
    TopRight,
    CenterLeft,
    Center,
    CenterRight,
    BottomLeft,
    BottomCenter,
    BottomRight,
    Custom { x: f32, y: f32 },
}

fn default_stroke_color() -> String {
    "#000000".to_string()
}
fn default_stroke_opacity() -> u32 {
    100
}

/// How the mark gets its colour.
#[derive(Debug, Clone, Copy, PartialEq, Default, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum InkMode {
    /// Use `color` and the `stroke_*` fields as given.
    #[default]
    Fixed,
    /// Pick light or dark ink for each picture, with a soft contrast edge
    /// where the background needs one. `color` and `stroke_*` are ignored.
    Auto,
}

/// Tile/repeat watermark across the entire image — the strongest
/// anti-screenshot pattern. When enabled, position and margin are
/// ignored; rows of marks follow the direction of `rotation`, and every
/// other row is shifted by half a step.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TileConfig {
    pub enabled: bool,
    /// Clear space between marks at REFERENCE_EDGE=1000. Scaled the same
    /// way fontSize and margin are.
    pub spacing: u32,
}

impl Default for TileConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            spacing: 200,
        }
    }
}

/// Frontend `VisibleWatermarkConfig` mirror.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VisibleConfig {
    pub visible_mark_text: String,
    pub font_size: u32,
    pub color: String,
    pub opacity: u32,
    /// Degrees, applied around the text block's centre. 0 = upright.
    pub rotation: f32,
    pub position: WatermarkPosition,
    pub margin: u32,
    /// Outline width at REFERENCE_EDGE=1000. 0 = no stroke. Scaled
    /// the same way fontSize and margin are. Defaults to 0 so
    /// configs persisted before this field was added still
    /// deserialize cleanly.
    #[serde(default)]
    pub stroke_width: u32,
    #[serde(default = "default_stroke_color")]
    pub stroke_color: String,
    #[serde(default = "default_stroke_opacity")]
    pub stroke_opacity: u32,
    /// Tile/repeat mode. When enabled, the text is stamped in a
    /// regular grid across the entire image. Position and margin
    /// are ignored.
    #[serde(default)]
    pub tile: TileConfig,
    /// Saved settings from before this field keep their fixed colour.
    #[serde(default)]
    pub ink: InkMode,
}

impl VisibleConfig {
    /// Whether this leaves anything on a picture. Blank text, invisible
    /// characters and zero opacity do not.
    pub fn draws(&self) -> bool {
        let text = self.visible_mark_text.chars().any(|c| !c.is_whitespace() && !is_ignorable(c));
        let outline =
            self.ink == InkMode::Fixed && self.stroke_width > 0 && self.stroke_opacity > 0;
        text && (self.opacity > 0 || outline)
    }
}

impl Default for VisibleConfig {
    fn default() -> Self {
        Self {
            visible_mark_text: String::new(),
            font_size: 32,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            stroke_width: 0,
            stroke_color: default_stroke_color(),
            stroke_opacity: default_stroke_opacity(),
            tile: TileConfig::default(),
            ink: InkMode::Fixed,
        }
    }
}

pub fn parse_hex_color(s: &str) -> Rgba<u8> {
    let s = s.trim_start_matches('#');
    // Text typed into the colour field arrives here on every keystroke.
    // Slicing below needs one byte per character.
    let s = if s.bytes().all(|b| b.is_ascii_hexdigit()) { s } else { "" };
    let bytes = match s.len() {
        3 => {
            let r = u8::from_str_radix(&s[0..1].repeat(2), 16).unwrap_or(0);
            let g = u8::from_str_radix(&s[1..2].repeat(2), 16).unwrap_or(0);
            let b = u8::from_str_radix(&s[2..3].repeat(2), 16).unwrap_or(0);
            [r, g, b]
        }
        6 => {
            let r = u8::from_str_radix(&s[0..2], 16).unwrap_or(0);
            let g = u8::from_str_radix(&s[2..4], 16).unwrap_or(0);
            let b = u8::from_str_radix(&s[4..6], 16).unwrap_or(0);
            [r, g, b]
        }
        _ => [0, 0, 0],
    };
    Rgba([bytes[0], bytes[1], bytes[2], 255])
}

/// Top-left corner of a `block_w` x `block_h` block on the picture.
///
/// There is deliberately no clamping. When the block is larger than the
/// picture it overflows both edges equally for centred anchors and the
/// far edge for the others, and the user sees exactly that.
pub fn anchor_origin(
    (image_w, image_h): (f32, f32),
    (block_w, block_h): (f32, f32),
    position: WatermarkPosition,
    margin: f32,
) -> (f32, f32) {
    use WatermarkPosition::*;
    let x = match position {
        TopLeft | CenterLeft | BottomLeft => margin,
        TopCenter | Center | BottomCenter => (image_w - block_w) / 2.0,
        TopRight | CenterRight | BottomRight => image_w - block_w - margin,
        // The fractions name the block's centre, margin not applied: the
        // user dragged the mark to exactly this point.
        Custom { x, .. } => x * image_w - block_w / 2.0,
    };
    let y = match position {
        TopLeft | TopCenter | TopRight => margin,
        CenterLeft | Center | CenterRight => (image_h - block_h) / 2.0,
        BottomLeft | BottomCenter | BottomRight => image_h - block_h - margin,
        Custom { y, .. } => y * image_h - block_h / 2.0,
    };
    (x, y)
}

/// [`anchor_origin`] on whole pixels.
pub fn compute_position(
    image_w: u32,
    image_h: u32,
    block_w: u32,
    block_h: u32,
    position: WatermarkPosition,
    margin: u32,
) -> (i32, i32) {
    let (x, y) = anchor_origin(
        (image_w as f32, image_h as f32),
        (block_w as f32, block_h as f32),
        position,
        margin as f32,
    );
    (x.round() as i32, y.round() as i32)
}

fn alignment(position: WatermarkPosition) -> Align {
    use WatermarkPosition::*;
    match position {
        TopLeft | CenterLeft | BottomLeft => Align::Left,
        TopCenter | Center | BottomCenter | Custom { .. } => Align::Center,
        TopRight | CenterRight | BottomRight => Align::Right,
    }
}

/// Rotations smaller than this are drawn upright, without resampling.
const MIN_ROTATION: f32 = 0.05;

/// Smallest step between repeated marks, in reference units.
const MIN_TILE_STEP: f32 = 12.0;

/// Reach of the automatic contrast edge, as a fraction of the font size.
const EDGE_REACH: f32 = 0.14;

/// Opacity of the contrast edge next to the glyph when the background
/// needs all of it.
const EDGE_STRENGTH: f32 = 0.62;

/// Where the marks go, in reference units: the picture's short edge is
/// always [`REFERENCE_EDGE`] long, whatever its size in pixels.
struct Layout<'a> {
    config: &'a VisibleConfig,
    /// Pixels per reference unit.
    scale: f32,
    width: f32,
    height: f32,
    block_w: f32,
    block_h: f32,
    rotation: f32,
}

impl<'a> Layout<'a> {
    fn new(config: &'a VisibleConfig, typeface: &Typeface, width: u32, height: u32) -> Self {
        let scale = width.min(height).max(1) as f32 / REFERENCE_EDGE;
        let block = TextBlock::new(typeface, font_units(config), &config.visible_mark_text);
        Layout {
            config,
            scale,
            width: width as f32 / scale,
            height: height as f32 / scale,
            block_w: block.width,
            block_h: block.height,
            rotation: if config.rotation.abs() > MIN_ROTATION {
                config.rotation
            } else {
                0.0
            },
        }
    }

    /// Centre of a single mark.
    fn centre(&self) -> (f32, f32) {
        let (x, y) = anchor_origin(
            (self.width, self.height),
            (self.block_w, self.block_h),
            self.config.position,
            self.config.margin as f32,
        );
        (x + self.block_w / 2.0, y + self.block_h / 2.0)
    }

    /// Centres of the repeated marks relative to the picture's centre.
    /// Rows run along the text, like the lines of a page turned with it.
    fn lattice(&self) -> Vec<(f32, f32)> {
        let gap = self.config.tile.spacing as f32;
        let along = (self.block_w + gap).max(MIN_TILE_STEP);
        let across = (self.block_h + gap).max(MIN_TILE_STEP);
        let (sin, cos) = sin_cos(self.rotation);
        let (reach_x, reach_y) =
            rotated_half_extents(self.block_w, self.block_h, self.rotation);
        let (limit_x, limit_y) = (self.width / 2.0 + reach_x, self.height / 2.0 + reach_y);
        // The same limits measured along and across the text. A mark
        // outside either pair does not touch the picture.
        let (half_u, half_v) = rotated_half_extents(self.width, self.height, self.rotation);
        let (limit_u, limit_v) = (half_u + self.block_w / 2.0, half_v + self.block_h / 2.0);

        let rows = (limit_v / across).ceil() as i32;
        let columns = (limit_u / along).ceil() as i32 + 1;
        let mut centres = Vec::new();
        for row in -rows..=rows {
            let shift = if row % 2 == 0 { 0.0 } else { along / 2.0 };
            let v = row as f32 * across;
            for column in -columns..=columns {
                let u = column as f32 * along + shift;
                let (x, y) = (u * cos - v * sin, u * sin + v * cos);
                let near = u.abs() < limit_u && v.abs() < limit_v;
                if near && x.abs() < limit_x && y.abs() < limit_y {
                    centres.push((x, y));
                }
            }
        }
        centres
    }

    /// The upright box around a mark centred at `centre`, as fractions
    /// of the picture.
    fn area(&self, centre: (f32, f32)) -> Area {
        let (half_w, half_h) = rotated_half_extents(self.block_w, self.block_h, self.rotation);
        let (w, h) = (self.width as f64, self.height as f64);
        Area {
            left: (centre.0 - half_w) as f64 / w,
            top: (centre.1 - half_h) as f64 / h,
            right: (centre.0 + half_w) as f64 / w,
            bottom: (centre.1 + half_h) as f64 / h,
        }
    }
}

fn font_units(config: &VisibleConfig) -> f32 {
    config.font_size.max(1) as f32
}

/// Bounding box of a single mark in pixels, `(x, y, width, height)`.
/// `None` when there is no text, when the text cannot be drawn, or in
/// tile mode, where no single box exists.
pub fn compute_watermark_bbox(
    image_w: u32,
    image_h: u32,
    config: &VisibleConfig,
    fonts: &Fonts,
) -> Option<(i32, i32, u32, u32)> {
    if config.tile.enabled || config.visible_mark_text.trim().is_empty() {
        return None;
    }
    let typeface = fonts.typeface_for(&config.visible_mark_text).ok()?;
    let layout = Layout::new(config, &typeface, image_w, image_h);
    let area = layout.area(layout.centre());
    let (w, h) = (image_w as f64, image_h as f64);
    let (left, top) = ((area.left * w).floor(), (area.top * h).floor());
    Some((
        left as i32,
        top as i32,
        ((area.right * w).ceil() - left) as u32,
        ((area.bottom * h).ceil() - top) as u32,
    ))
}

/// Largest upright mark, in pixels. Far beyond any mark that fits on a
/// picture; stops a pasted page of text from using up all memory.
const MAX_MARK_PIXELS: f32 = 64_000_000.0;

/// Start of the error for a text beyond [`MAX_MARK_PIXELS`].
pub const TEXT_TOO_LARGE: &str = "The text is too long for this size.";

/// One mark, ready to composite: the glyphs and what surrounds them.
struct Stamp {
    fill: Mask,
    /// Outline or contrast edge, already cut away under the glyphs.
    edge: Option<Mask>,
    /// Set when the masks are still upright because their rotated copies
    /// would be larger than the picture.
    turn: Option<Turn>,
    /// From the mark's centre to the top-left corner of what is drawn, in
    /// pixels.
    offset: (f32, f32),
}

/// Colour and opacity (0 to 1) of the two layers of a stamp.
#[derive(Clone, Copy)]
struct Paint {
    fill: (Rgba<u8>, f32),
    edge: (Rgba<u8>, f32),
}

impl Paint {
    fn fixed(config: &VisibleConfig) -> Self {
        Paint {
            fill: (parse_hex_color(&config.color), percent(config.opacity)),
            edge: (
                parse_hex_color(&config.stroke_color),
                percent(config.stroke_opacity),
            ),
        }
    }

    fn automatic(config: &VisibleConfig, ink: Ink) -> Self {
        let opacity = percent(config.opacity);
        Paint {
            fill: (ink.fill(), opacity),
            edge: (ink.edge_color(), opacity * ink.edge * EDGE_STRENGTH),
        }
    }
}

fn percent(value: u32) -> f32 {
    value.min(100) as f32 / 100.0
}

impl Stamp {
    fn new(
        config: &VisibleConfig,
        typeface: &Typeface,
        layout: &Layout,
        canvas_pixels: u64,
    ) -> Result<Self, String> {
        let font_px = font_units(config) * layout.scale;
        let automatic = config.ink == InkMode::Auto;
        let reach = if automatic {
            font_px * EDGE_REACH
        } else {
            config.stroke_width as f32 * layout.scale
        };

        let pad = reach.ceil() as u32 + 1;
        let block = TextBlock::new(typeface, font_px, &config.visible_mark_text);
        let margins = pad as f32 * 2.0 + font_px;
        if (block.width + margins) * (block.height + margins) > MAX_MARK_PIXELS {
            return Err(TEXT_TOO_LARGE.into());
        }
        let mut fill = block.rasterize(alignment(config.position), pad);
        let mut edge = (reach > 0.0).then(|| {
            let mut edge = if automatic {
                fill.map_distance(|d| {
                    let near = (1.0 - d / reach).max(0.0);
                    near * near
                })
            } else {
                fill.map_distance(|d| reach + 0.5 - d)
            };
            for (outside, glyph) in edge.data.iter_mut().zip(&fill.data) {
                *outside = (*outside as u32 * (255 - *glyph as u32) / 255) as u8;
            }
            edge
        });

        // The masks carry more spare room on the right and below, so
        // their centre is not the block's centre. Follow the difference
        // through the rotation.
        let from_centre = (
            pad as f32 + block.width / 2.0 - fill.width as f32 / 2.0,
            pad as f32 + block.height / 2.0 - fill.height as f32 / 2.0,
        );
        let mut shift = from_centre;
        let mut size = (fill.width, fill.height);
        let mut turn = None;
        if layout.rotation != 0.0 {
            let rotated = Turn::new(fill.width, fill.height, layout.rotation);
            size = (rotated.width, rotated.height);
            if size.0 as u64 * size.1 as u64 > canvas_pixels {
                turn = Some(rotated);
            } else {
                fill = fill.rotate(layout.rotation);
                edge = edge.map(|mask| mask.rotate(layout.rotation));
            }
            let (sin, cos) = sin_cos(layout.rotation);
            shift = (
                from_centre.0 * cos - from_centre.1 * sin,
                from_centre.0 * sin + from_centre.1 * cos,
            );
        }
        Ok(Stamp {
            offset: (-shift.0 - size.0 as f32 / 2.0, -shift.1 - size.1 as f32 / 2.0),
            fill,
            edge,
            turn,
        })
    }

    /// Returns whether any of the mark landed on the canvas.
    fn draw(&self, canvas: &mut RgbaImage, centre: (f32, f32), paint: Paint) -> bool {
        let x = (centre.0 + self.offset.0).round() as i32;
        let y = (centre.1 + self.offset.1).round() as i32;
        let mut layer = |mask: &Mask, paint| match &self.turn {
            Some(turn) => blend_mask(canvas, (turn.width, turn.height), x, y, paint, |mx, my| {
                turn.coverage(mask, mx, my)
            }),
            None => blend_mask(canvas, (mask.width, mask.height), x, y, paint, |mx, my| {
                mask.data[(my * mask.width + mx) as usize]
            }),
        };
        let edge = self.edge.as_ref().is_some_and(|edge| layer(edge, paint.edge));
        layer(&self.fill, paint.fill) || edge
    }
}

/// Composite one colour through a mask of `size`, clipped to the canvas.
/// Returns whether anything was left to draw.
fn blend_mask(
    canvas: &mut RgbaImage,
    size: (u32, u32),
    x: i32,
    y: i32,
    (color, opacity): (Rgba<u8>, f32),
    coverage_at: impl Fn(u32, u32) -> u8,
) -> bool {
    if opacity <= 0.0 {
        return false;
    }
    let mut drawn = false;
    let (canvas_w, canvas_h) = (canvas.width() as i32, canvas.height() as i32);
    let columns = 0.max(-x)..(size.0 as i32).min(canvas_w - x);
    for my in 0.max(-y)..(size.1 as i32).min(canvas_h - y) {
        for mx in columns.clone() {
            let coverage = coverage_at(mx as u32, my as u32);
            if coverage > 0 {
                let pixel = canvas.get_pixel_mut((x + mx) as u32, (y + my) as u32);
                blend(pixel, color, coverage as f32 / 255.0 * opacity);
                drawn = true;
            }
        }
    }
    drawn
}

/// Source-over on non-premultiplied pixels.
fn blend(under: &mut Rgba<u8>, color: Rgba<u8>, alpha: f32) {
    let under_alpha = under.0[3] as f32 / 255.0;
    let out_alpha = alpha + under_alpha * (1.0 - alpha);
    if out_alpha <= 0.0 {
        return;
    }
    let share = alpha / out_alpha;
    for channel in 0..3 {
        let below = under.0[channel] as f32;
        under.0[channel] = (below + (color.0[channel] as f32 - below) * share).round() as u8;
    }
    under.0[3] = (out_alpha * 255.0).round() as u8;
}

/// Draw the visible mark on a copy of `source`.
pub fn render(
    source: &DynamicImage,
    config: &VisibleConfig,
    fonts: &Fonts,
) -> Result<RgbaImage, String> {
    let mut canvas = source.to_rgba8();
    render_onto(&mut canvas, config, fonts, None)?;
    Ok(canvas)
}

/// Draw the visible mark on `canvas`. Returns whether any of it landed
/// there.
///
/// `tone` is the original picture's tone map. Without it, automatic ink
/// is chosen from `canvas` itself, which is right only when that is the
/// original at full size.
pub fn render_onto(
    canvas: &mut RgbaImage,
    config: &VisibleConfig,
    fonts: &Fonts,
    tone: Option<&ToneMap>,
) -> Result<bool, String> {
    let (width, height) = canvas.dimensions();
    if config.visible_mark_text.trim().is_empty() || width == 0 || height == 0 {
        return Ok(false);
    }

    let typeface = fonts.typeface_for(&config.visible_mark_text)?;
    let layout = Layout::new(config, &typeface, width, height);
    let stamp = Stamp::new(config, &typeface, &layout, width as u64 * height as u64)?;
    let scale = layout.scale;

    if config.ink == InkMode::Fixed {
        let paint = Paint::fixed(config);
        let mut drawn = false;
        for centre in centres(&layout) {
            drawn |= stamp.draw(canvas, (centre.0 * scale, centre.1 * scale), paint);
        }
        return Ok(drawn);
    }

    let measured;
    let tone = match tone {
        Some(tone) => tone,
        None => {
            measured = ToneMap::from_image(canvas);
            &measured
        }
    };
    // Ink is chosen in the original's layout. The canvas may be a scaled
    // copy whose sides were rounded to whole pixels.
    let original = Layout::new(config, &typeface, tone.width, tone.height);

    if !config.tile.enabled {
        let ink = tone.ink_for(original.area(original.centre()));
        let (x, y) = layout.centre();
        return Ok(stamp.draw(canvas, (x * scale, y * scale), Paint::automatic(config, ink)));
    }

    let overall = tone.ink_for(Area { left: 0.0, top: 0.0, right: 1.0, bottom: 1.0 });
    let mut drawn = false;
    for (dx, dy) in layout.lattice() {
        let spot = (original.width / 2.0 + dx, original.height / 2.0 + dy);
        let ink = tone.ink_near(original.area(spot), overall);
        let centre = ((layout.width / 2.0 + dx) * scale, (layout.height / 2.0 + dy) * scale);
        drawn |= stamp.draw(canvas, centre, Paint::automatic(config, ink));
    }
    Ok(drawn)
}

/// Every mark's centre in reference units.
fn centres(layout: &Layout) -> Vec<(f32, f32)> {
    if !layout.config.tile.enabled {
        return vec![layout.centre()];
    }
    let (cx, cy) = (layout.width / 2.0, layout.height / 2.0);
    layout.lattice().iter().map(|(x, y)| (cx + x, cy + y)).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hex_color_long_form() {
        let c = parse_hex_color("#ff4444");
        assert_eq!(c.0, [0xff, 0x44, 0x44, 255]);
    }

    #[test]
    fn hex_color_short_form() {
        let c = parse_hex_color("#f44");
        assert_eq!(c.0, [0xff, 0x44, 0x44, 255]);
    }

    #[test]
    fn hex_color_without_hash() {
        let c = parse_hex_color("000000");
        assert_eq!(c.0, [0, 0, 0, 255]);
    }

    #[test]
    fn position_top_left() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::TopLeft, 20);
        assert_eq!((x, y), (20, 20));
    }

    #[test]
    fn position_top_center() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::TopCenter, 20);
        assert_eq!((x, y), (450, 20));
    }

    #[test]
    fn position_top_right() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::TopRight, 20);
        assert_eq!((x, y), (880, 20));
    }

    #[test]
    fn position_center_left() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::CenterLeft, 20);
        assert_eq!((x, y), (20, 375));
    }

    #[test]
    fn position_center() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::Center, 20);
        assert_eq!((x, y), (450, 375));
    }

    #[test]
    fn position_center_right() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::CenterRight, 20);
        assert_eq!((x, y), (880, 375));
    }

    #[test]
    fn position_bottom_left() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::BottomLeft, 20);
        assert_eq!((x, y), (20, 730));
    }

    #[test]
    fn position_bottom_center() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::BottomCenter, 20);
        assert_eq!((x, y), (450, 730));
    }

    #[test]
    fn position_bottom_right() {
        let (x, y) = compute_position(1000, 800, 100, 50, WatermarkPosition::BottomRight, 20);
        assert_eq!((x, y), (880, 730));
    }

    #[test]
    fn position_top_left_with_overflowing_width_still_starts_at_margin() {
        // TopLeft uses margin directly for x. Overflow width doesn't
        // change that — the text still starts at (margin, margin)
        // and just extends past the right edge.
        let (x, y) = compute_position(100, 100, 200, 50, WatermarkPosition::TopLeft, 10);
        assert_eq!((x, y), (10, 10));
    }

    #[test]
    fn position_center_with_overflowing_width_returns_negative_x() {
        // CSS parity: when text is wider than the image and position
        // is Center, `transform: translate(-50%, -50%)` puts the text
        // div centered on the image — its left edge extends past the
        // image's left edge by (text_w - image_w) / 2. The renderer
        // MUST return that negative x so the export matches what the
        // preview shows. The previous `.max(0)` clamp silently shifted
        // the text to (0, y_centered), breaking WYSIWYG for any
        // user with text wider than their image.
        let (x, y) = compute_position(100, 100, 200, 50, WatermarkPosition::Center, 10);
        assert_eq!(x, -50);
        assert_eq!(y, 25); // (100 - 50) / 2
    }

    #[test]
    fn position_bottom_right_with_overflowing_width_returns_negative_x() {
        // For *Right positions: x = iw - tw - m. Overflow makes this
        // negative. CSS puts the text element's right edge at
        // (image_right - margin), so the left edge sits at
        // (image_right - margin - text_w) which equals iw - tw - m.
        // Same formula — keep matching by NOT clamping.
        let (x, y) = compute_position(100, 100, 200, 50, WatermarkPosition::BottomRight, 10);
        assert_eq!(x, -110); // 100 - 200 - 10
        assert_eq!(y, 40); // 100 - 50 - 10
    }

    #[test]
    fn render_with_empty_text_returns_original() {
        let fonts = Fonts::load().unwrap();
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(10, 10, Rgba([255, 255, 255, 255])));
        let cfg = VisibleConfig {
            visible_mark_text: "".to_string(),
            font_size: 12,
            color: "#000000".to_string(),
            opacity: 80,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            ..Default::default()
        };
        let out = render(&img, &cfg, &fonts).unwrap();
        assert_eq!(out.width(), 10);
        assert_eq!(out.height(), 10);
    }

    #[test]
    fn render_ascii_changes_pixels() {
        let fonts = Fonts::load().unwrap();
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(1200, 800, Rgba([255, 255, 255, 255])));
        let cfg = VisibleConfig {
            visible_mark_text: "Lumark".to_string(),
            font_size: 32,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 8,
            ..Default::default()
        };
        let out = render(&img, &cfg, &fonts).unwrap();
        let mut darkened = false;
        for p in out.pixels() {
            if p.0 != [255, 255, 255, 255] {
                darkened = true;
                break;
            }
        }
        assert!(darkened, "expected glyphs to leave dark pixels");
    }

    #[test]
    fn unfinished_colour_input_is_black_instead_of_a_panic() {
        for text in ["\u{FF03}", "é1", "無断", "+12", "#12345", ""] {
            assert_eq!(parse_hex_color(text).0, [0, 0, 0, 255], "{text}");
        }
    }

    /// Marks drawn through a [`Turn`] and marks rotated up front must not
    /// differ by a single byte, or the size of the canvas would show.
    #[test]
    fn large_turned_marks_match_small_ones() {
        let fonts = Fonts::load().unwrap();
        for (ink, stroke_width) in [(InkMode::Fixed, 4), (InkMode::Auto, 0)] {
            let config = VisibleConfig {
                visible_mark_text: "Turned mark".into(),
                font_size: 200,
                rotation: -37.0,
                stroke_width,
                ink,
                ..Default::default()
            };
            let typeface = fonts.typeface_for(&config.visible_mark_text).unwrap();
            let layout = Layout::new(&config, &typeface, 700, 500);
            let paint = Paint::fixed(&config);
            let draw = |canvas_pixels| {
                let stamp = Stamp::new(&config, &typeface, &layout, canvas_pixels).unwrap();
                let mut canvas = RgbaImage::from_pixel(700, 500, Rgba([200, 180, 90, 255]));
                stamp.draw(&mut canvas, (350.0, 250.0), paint);
                (stamp.turn.is_some(), canvas)
            };
            let (large, small) = (draw(1), draw(u64::MAX));
            assert!(large.0 && !small.0);
            assert!(large.1 == small.1);
        }
    }

    /// Rotated as a box this mark would need more than 2 GB.
    #[test]
    fn a_long_turned_line_is_drawn_and_a_page_of_text_is_refused() {
        let fonts = Fonts::load().unwrap();
        for tile in [false, true] {
            let config = |length| VisibleConfig {
                visible_mark_text: "Licence ".repeat(length),
                font_size: 200,
                rotation: 45.0,
                tile: TileConfig { enabled: tile, spacing: 110 },
                ..Default::default()
            };
            let mut canvas = RgbaImage::from_pixel(3000, 2000, Rgba([255, 255, 255, 255]));
            render_onto(&mut canvas, &config(40), &fonts, None).unwrap();
            assert!(canvas.pixels().any(|p| p.0[0] == 0));
            let error = render_onto(&mut canvas, &config(4000), &fonts, None).unwrap_err();
            assert_eq!(error, TEXT_TOO_LARGE);
        }
    }

    #[test]
    fn scale_to_image_matches_reference_at_1000px() {
        assert_eq!(scale_to_image(32, 1000, 1000), 32);
        assert_eq!(scale_to_image(32, 1500, 1000), 32);
    }

    #[test]
    fn scale_to_image_scales_up_for_larger_images() {
        assert_eq!(scale_to_image(32, 2000, 2400), 64);
        assert_eq!(scale_to_image(20, 4000, 6000), 80);
    }

    #[test]
    fn scale_to_image_scales_down_for_smaller_images() {
        assert_eq!(scale_to_image(32, 500, 800), 16);
    }

    #[test]
    fn scale_to_image_never_collapses_to_zero() {
        assert_eq!(scale_to_image(32, 50, 50), 2);
        assert_eq!(scale_to_image(1, 100, 100), 1);
        assert_eq!(scale_to_image(0, 100, 100), 1);
    }

    #[test]
    fn render_then_encode_produces_a_valid_png_file() {
        // End-to-end pipeline test: render watermark, then encode to
        // disk through the export module, then re-open the result.
        // If any step silently fails, this test catches it.
        use crate::export::{encode_to_path, OutputFormat};

        let fonts = Fonts::load().unwrap();
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(1200, 800, Rgba([220, 220, 220, 255])));
        let cfg = VisibleConfig {
            visible_mark_text: "hello world".to_string(),
            font_size: 48,
            color: "#ff0000".to_string(),
            opacity: 80,
            rotation: -20.0,
            position: WatermarkPosition::Center,
            margin: 24,
            ..Default::default()
        };

        let rendered =
            render(&img, &cfg, &fonts).expect("render must not fail on a normal config");
        assert_eq!(rendered.width(), 1200);
        assert_eq!(rendered.height(), 800);

        let dir = std::env::temp_dir().join("lumark-pipeline-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = dir.join("watermarked.png");
        let _ = std::fs::remove_file(&out);

        encode_to_path(&rendered, &out, OutputFormat::Png, 100, None)
            .expect("encode_to_path must succeed");

        assert!(
            out.exists(),
            "PNG file was not written to {}",
            out.display()
        );
        let meta = std::fs::metadata(&out).unwrap();
        assert!(
            meta.len() > 100,
            "output is suspiciously small: {} bytes",
            meta.len()
        );

        // Re-open to prove it's a valid PNG.
        let decoded = image::open(&out).expect("output must be a valid image");
        assert_eq!(decoded.width(), 1200);
        assert_eq!(decoded.height(), 800);

        // Some pixel somewhere must be red-ish from the watermark.
        let rgba = decoded.to_rgba8();
        let mut found_red = false;
        for p in rgba.pixels() {
            // Allow some antialiasing toward gray; r should dominate g/b.
            if p.0[0] > 150 && p.0[1] < 200 && p.0[2] < 200 {
                found_red = true;
                break;
            }
        }
        assert!(found_red, "no red watermark pixels found in exported file");
    }

    #[test]
    fn opacity_is_never_exceeded() {
        // Thickened CJK glyphs are drawn twice, and glyphs may touch.
        // Neither may push a pixel past the opacity the user chose.
        let fonts = Fonts::load().unwrap();
        for text in ["test", "僅供測試"] {
            let mut canvas = RgbaImage::from_pixel(1000, 1000, Rgba([0, 0, 0, 255]));
            let cfg = VisibleConfig {
                visible_mark_text: text.to_string(),
                font_size: 80,
                color: "#ffffff".to_string(),
                opacity: 50,
                ..Default::default()
            };
            render_onto(&mut canvas, &cfg, &fonts, None).unwrap();
            let brightest = canvas.pixels().map(|p| p.0[0]).max().unwrap();
            assert_eq!(brightest, 128, "{text}");
        }
    }

    #[test]
    fn stroke_does_not_tint_a_translucent_fill() {
        // White at 50 % over mid-grey must stay lighter than the picture
        // inside the letters even with a solid black outline.
        let fonts = Fonts::load().unwrap();
        let mut canvas = RgbaImage::from_pixel(1000, 1000, Rgba([120, 120, 120, 255]));
        let cfg = VisibleConfig {
            visible_mark_text: "I".to_string(),
            font_size: 600,
            color: "#ffffff".to_string(),
            opacity: 50,
            stroke_width: 6,
            ..Default::default()
        };
        render_onto(&mut canvas, &cfg, &fonts, None).unwrap();
        assert_eq!(canvas.get_pixel(500, 500).0, [188, 188, 188, 255]);
        assert!(canvas.pixels().any(|p| p.0[0] < 5), "outline must be solid black");
    }

    #[test]
    fn rotated_light_text_has_no_dark_fringe() {
        let fonts = Fonts::load().unwrap();
        let mut canvas = RgbaImage::from_pixel(1000, 1000, Rgba([120, 120, 120, 255]));
        let cfg = VisibleConfig {
            visible_mark_text: "Fringe".to_string(),
            font_size: 120,
            color: "#ffffff".to_string(),
            rotation: -25.0,
            ..Default::default()
        };
        render_onto(&mut canvas, &cfg, &fonts, None).unwrap();
        assert!(canvas.pixels().all(|p| p.0[0] >= 120));
    }

    /// Share of the picture's area the mark darkens, and its centroid
    /// and extent in fractions of the picture.
    fn footprint(size: (u32, u32), cfg: &VisibleConfig, fonts: &Fonts) -> [f64; 7] {
        let mut canvas = RgbaImage::from_pixel(size.0, size.1, Rgba([255, 255, 255, 255]));
        render_onto(&mut canvas, cfg, fonts, None).unwrap();
        let (w, h) = (size.0 as f64, size.1 as f64);
        let (mut ink, mut sx, mut sy) = (0.0, 0.0, 0.0);
        let mut edges = [1.0f64, 1.0, 0.0, 0.0];
        for (x, y, p) in canvas.enumerate_pixels() {
            let amount = (255 - p.0[0]) as f64 / 255.0;
            let (fx, fy) = ((x as f64 + 0.5) / w, (y as f64 + 0.5) / h);
            ink += amount;
            sx += amount * fx;
            sy += amount * fy;
            if amount > 0.5 {
                edges = [edges[0].min(fx), edges[1].min(fy), edges[2].max(fx), edges[3].max(fy)];
            }
        }
        [ink / (w * h), sx / ink, sy / ink, edges[0], edges[1], edges[2], edges[3]]
    }

    #[test]
    fn preview_size_and_export_size_draw_the_same_mark() {
        // The contract in one test: weight, place and extent do not
        // depend on resolution. A 1-pixel synthetic bold used to make a
        // mark visibly thinner in a 24-megapixel export.
        let fonts = Fonts::load().unwrap();
        let base = VisibleConfig {
            visible_mark_text: "© Snow Studio\n2026".to_string(),
            font_size: 34,
            position: WatermarkPosition::BottomRight,
            margin: 24,
            ..Default::default()
        };
        let cases = [
            base.clone(),
            VisibleConfig { visible_mark_text: "無断転載禁止".into(), font_size: 24, ..base.clone() },
            VisibleConfig { rotation: -30.0, position: WatermarkPosition::Center, ..base.clone() },
            VisibleConfig { stroke_width: 3, ..base.clone() },
            VisibleConfig {
                rotation: -30.0,
                tile: TileConfig { enabled: true, spacing: 120 },
                ..base
            },
        ];
        for cfg in &cases {
            let preview = footprint((1500, 1000), cfg, &fonts);
            let export = footprint((4500, 3000), cfg, &fonts);
            assert!(
                (preview[0] / export[0] - 1.0).abs() < 0.05,
                "weight: {preview:?} vs {export:?} for {cfg:?}"
            );
            for i in 1..7 {
                assert!(
                    (preview[i] - export[i]).abs() < 0.0015,
                    "geometry {i}: {preview:?} vs {export:?} for {cfg:?}"
                );
            }
        }
    }

    #[test]
    fn automatic_ink_follows_the_original_and_not_the_canvas() {
        // The preview draws on a scaled copy. Handing it the original's
        // tone map must settle the ink even when the copy looks different.
        let fonts = Fonts::load().unwrap();
        let cfg = VisibleConfig {
            visible_mark_text: "Auto".to_string(),
            font_size: 100,
            ink: InkMode::Auto,
            ..Default::default()
        };
        let night = RgbaImage::from_pixel(3000, 2000, Rgba([20, 20, 20, 255]));
        let tone = ToneMap::from_image(&night);
        let mut canvas = RgbaImage::from_pixel(300, 200, Rgba([250, 250, 250, 255]));
        render_onto(&mut canvas, &cfg, &fonts, Some(&tone)).unwrap();
        assert!(canvas.pixels().all(|p| p.0[0] >= 250), "light ink expected");

        render_onto(&mut canvas, &cfg, &fonts, None).unwrap();
        assert!(canvas.pixels().any(|p| p.0[0] < 30), "dark ink expected");
    }

    #[test]
    fn repeated_marks_change_ink_with_the_picture() {
        let fonts = Fonts::load().unwrap();
        let cfg = VisibleConfig {
            visible_mark_text: "PROOF".to_string(),
            font_size: 40,
            ink: InkMode::Auto,
            tile: TileConfig { enabled: true, spacing: 80 },
            ..Default::default()
        };
        let mut canvas = RgbaImage::from_fn(1000, 1000, |_, y| {
            let v = if y < 500 { 245 } else { 15 };
            Rgba([v, v, v, 255])
        });
        render_onto(&mut canvas, &cfg, &fonts, None).unwrap();
        assert!(canvas.enumerate_pixels().any(|(_, y, p)| y < 400 && p.0[0] < 30));
        assert!(canvas.enumerate_pixels().any(|(_, y, p)| y > 600 && p.0[0] > 240));
    }

    #[test]
    fn undrawable_text_is_an_error_not_an_empty_box() {
        let fonts = Fonts::load().unwrap();
        let mut canvas = RgbaImage::new(100, 100);
        let cfg = VisibleConfig { visible_mark_text: "한글".into(), ..Default::default() };
        let err = render_onto(&mut canvas, &cfg, &fonts, None).unwrap_err();
        assert!(err.contains("한글"), "{err}");
    }

    #[test]
    fn bounding_box_hugs_the_mark() {
        let fonts = Fonts::load().unwrap();
        let cfg = VisibleConfig {
            visible_mark_text: "Bounds".to_string(),
            font_size: 90,
            rotation: -30.0,
            position: WatermarkPosition::Custom { x: 0.4, y: 0.6 },
            ..Default::default()
        };
        let [_, _, _, left, top, right, bottom] = footprint((1200, 1000), &cfg, &fonts);
        let (x, y, w, h) = compute_watermark_bbox(1200, 1000, &cfg, &fonts).unwrap();
        let (x, y) = (x as f64 / 1200.0, y as f64 / 1000.0);
        let (x1, y1) = (x + w as f64 / 1200.0, y + h as f64 / 1000.0);
        assert!(x <= left && y <= top && x1 >= right && y1 >= bottom);
        assert!(left - x < 0.04 && x1 - right < 0.04, "box is loose: {x} {left} {right} {x1}");
    }

    #[test]
    fn position_custom_anchor_centers_text_at_fraction() {
        // Custom { x: 0.25, y: 0.75 } on a 1000×800 image should
        // place the text's centre at (250, 600), so the top-left
        // origin sits at (250 - text_w/2, 600 - text_h/2).
        let (x, y) = compute_position(
            1000,
            800,
            120,
            40,
            WatermarkPosition::Custom { x: 0.25, y: 0.75 },
            999, // margin must be ignored for Custom
        );
        assert_eq!(x, 250 - 60);
        assert_eq!(y, 600 - 20);
    }

    #[test]
    fn position_custom_off_canvas_is_honoured() {
        // Dragging past the image edge should produce off-canvas
        // origins, not clamp. Consistent with the existing overflow
        // contract for grid anchors. (CSS parity: translate(-50%, -50%)
        // on a div positioned absolutely past the parent edge keeps
        // its negative origin.)
        let (x, y) = compute_position(
            1000,
            800,
            200,
            60,
            WatermarkPosition::Custom { x: 1.2, y: -0.1 },
            0,
        );
        assert_eq!(x, 1200 - 100);
        assert_eq!(y, -80 - 30);
    }

    #[test]
    fn watermark_position_deserializes_grid_strings() {
        // Existing persisted configs use kebab-case strings; the new
        // Custom variant must NOT break that backwards compatibility.
        let p: WatermarkPosition = serde_json::from_str("\"bottom-right\"").unwrap();
        assert!(matches!(p, WatermarkPosition::BottomRight));
    }

    #[test]
    fn watermark_position_deserializes_custom_object() {
        let p: WatermarkPosition =
            serde_json::from_str("{\"custom\":{\"x\":0.3,\"y\":0.7}}").unwrap();
        match p {
            WatermarkPosition::Custom { x, y } => {
                assert!((x - 0.3).abs() < 1e-6);
                assert!((y - 0.7).abs() < 1e-6);
            }
            _ => panic!("expected Custom variant"),
        }
    }

    #[test]
    fn visible_config_deserializes_without_stroke_fields() {
        // Existing localStorage payloads predate the stroke fields.
        // Serde defaults must keep them deserializing cleanly.
        let json = r##"{
            "visibleMarkText": "hi",
            "fontSize": 32,
            "color": "#000000",
            "opacity": 80,
            "rotation": 0.0,
            "position": "center",
            "margin": 16
        }"##;
        let cfg: VisibleConfig = serde_json::from_str(json).unwrap();
        assert_eq!(cfg.stroke_width, 0);
        assert_eq!(cfg.stroke_color, "#000000");
        assert_eq!(cfg.stroke_opacity, 100);
        assert_eq!(cfg.ink, InkMode::Fixed, "old settings keep their colour");
    }

    #[test]
    fn render_with_stroke_widens_visible_footprint() {
        // A stroke around the glyphs must produce a wider painted
        // bounding box than the same render without a stroke. We
        // measure footprint by counting non-source pixels at the
        // text's row. Both renders share the same source colour, so
        // any non-source pixel is watermark-related.
        let fonts = Fonts::load().unwrap();
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            1200,
            800,
            Rgba([200, 200, 200, 255]),
        ));

        let cfg_no_stroke = VisibleConfig {
            visible_mark_text: "AA".to_string(),
            font_size: 80,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            ..Default::default()
        };
        let cfg_with_stroke = VisibleConfig {
            stroke_width: 6,
            stroke_color: "#ff0000".to_string(),
            stroke_opacity: 100,
            ..cfg_no_stroke.clone()
        };

        let count_non_source = |rendered: &RgbaImage| -> u32 {
            let mut n = 0;
            for p in rendered.pixels() {
                if p.0 != [200, 200, 200, 255] {
                    n += 1;
                }
            }
            n
        };

        let no_stroke = render(&img, &cfg_no_stroke, &fonts).unwrap();
        let with_stroke = render(&img, &cfg_with_stroke, &fonts).unwrap();
        let n1 = count_non_source(&no_stroke);
        let n2 = count_non_source(&with_stroke);
        assert!(
            n2 > n1,
            "stroke should add painted pixels; got n1={n1}, n2={n2}"
        );
    }

    #[test]
    fn render_with_stroke_uses_stroke_colour() {
        // Fill black, stroke red — there must be red pixels in the
        // output that didn't exist without a stroke.
        let fonts = Fonts::load().unwrap();
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            600,
            400,
            Rgba([255, 255, 255, 255]),
        ));
        let cfg = VisibleConfig {
            visible_mark_text: "B".to_string(),
            font_size: 64,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            stroke_width: 4,
            stroke_color: "#ff0000".to_string(),
            stroke_opacity: 100,
            ..Default::default()
        };
        let out = render(&img, &cfg, &fonts).unwrap();
        let mut found_red = false;
        for p in out.pixels() {
            if p.0[0] > 180 && p.0[1] < 80 && p.0[2] < 80 && p.0[3] == 255 {
                found_red = true;
                break;
            }
        }
        assert!(found_red, "stroke colour must appear in output pixels");
    }

    #[test]
    fn render_with_custom_position_changes_visible_pixels_under_drag() {
        // Anchored top-left of frame vs anchored bottom-right —
        // the painted glyph centre should land in those quadrants
        // respectively.
        let fonts = Fonts::load().unwrap();
        let img = DynamicImage::ImageRgba8(RgbaImage::from_pixel(
            800,
            600,
            Rgba([255, 255, 255, 255]),
        ));
        let cfg_tl = VisibleConfig {
            visible_mark_text: "X".to_string(),
            font_size: 48,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Custom { x: 0.1, y: 0.1 },
            margin: 0,
            ..Default::default()
        };
        let cfg_br = VisibleConfig {
            position: WatermarkPosition::Custom { x: 0.9, y: 0.9 },
            ..cfg_tl.clone()
        };

        let centroid = |img: &RgbaImage| -> (f32, f32) {
            let mut sx = 0.0_f32;
            let mut sy = 0.0_f32;
            let mut n = 0.0_f32;
            for (x, y, p) in img.enumerate_pixels() {
                if p.0 != [255, 255, 255, 255] {
                    sx += x as f32;
                    sy += y as f32;
                    n += 1.0;
                }
            }
            (sx / n.max(1.0), sy / n.max(1.0))
        };

        let img_tl = render(&img, &cfg_tl, &fonts).unwrap();
        let img_br = render(&img, &cfg_br, &fonts).unwrap();
        let (cx_tl, cy_tl) = centroid(&img_tl);
        let (cx_br, cy_br) = centroid(&img_br);
        // (0.1 * 800, 0.1 * 600) = (80, 60). Allow some slack for
        // glyph footprint vs centroid.
        assert!(cx_tl < 200.0 && cy_tl < 200.0, "TL centroid {cx_tl},{cy_tl}");
        assert!(cx_br > 600.0 && cy_br > 400.0, "BR centroid {cx_br},{cy_br}");
    }

    #[test]
    fn render_tile_mode_covers_entire_canvas() {
        let fonts = Fonts::load().unwrap();
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(800, 600, Rgba([255, 255, 255, 255])));
        let cfg = VisibleConfig {
            visible_mark_text: "SAMPLE".to_string(),
            font_size: 24,
            color: "#000000".to_string(),
            opacity: 40,
            rotation: -30.0,
            position: WatermarkPosition::Center,
            margin: 0,
            tile: TileConfig {
                enabled: true,
                spacing: 150,
            },
            ..Default::default()
        };
        let out = render(&img, &cfg, &fonts).unwrap();

        // Count non-white pixels. Tile mode should produce
        // significantly more watermark coverage than a single stamp.
        let wm_pixels: u32 = out
            .pixels()
            .filter(|p| p.0 != [255, 255, 255, 255])
            .count() as u32;

        // With spacing 150 on an 800x600 image, we expect many tiles.
        // A single "SAMPLE" at font 24 is roughly 100x20 px — single
        // placement would paint ~2000 pixels. Tile mode should paint
        // at least 10x that.
        assert!(
            wm_pixels > 5_000,
            "tile mode should cover much of the canvas; got {wm_pixels} non-white pixels"
        );

        // Verify coverage in all four quadrants.
        let in_quadrant = |qx: u32, qy: u32| -> bool {
            let x_start = qx * (800 / 2);
            let y_start = qy * (600 / 2);
            for y in y_start..y_start + 300 {
                for x in x_start..x_start + 400 {
                    let p = out.get_pixel(x.min(799), y.min(599));
                    if p.0 != [255, 255, 255, 255] {
                        return true;
                    }
                }
            }
            false
        };
        assert!(in_quadrant(0, 0), "tile must reach top-left quadrant");
        assert!(in_quadrant(1, 0), "tile must reach top-right quadrant");
        assert!(in_quadrant(0, 1), "tile must reach bottom-left quadrant");
        assert!(in_quadrant(1, 1), "tile must reach bottom-right quadrant");
    }

    #[test]
    fn render_with_rotation_changes_pixel_footprint() {
        let fonts = Fonts::load().unwrap();
        let img =
            DynamicImage::ImageRgba8(RgbaImage::from_pixel(1200, 800, Rgba([255, 255, 255, 255])));
        let mut cfg = VisibleConfig {
            visible_mark_text: "lumark".to_string(),
            font_size: 80,
            color: "#000000".to_string(),
            opacity: 100,
            rotation: 0.0,
            position: WatermarkPosition::Center,
            margin: 0,
            ..Default::default()
        };

        let bbox = |img: &RgbaImage| -> (u32, u32) {
            let mut min_x = img.width();
            let mut min_y = img.height();
            let mut max_x = 0;
            let mut max_y = 0;
            for (x, y, p) in img.enumerate_pixels() {
                if p.0 != [255, 255, 255, 255] {
                    min_x = min_x.min(x);
                    min_y = min_y.min(y);
                    max_x = max_x.max(x);
                    max_y = max_y.max(y);
                }
            }
            (max_x.saturating_sub(min_x), max_y.saturating_sub(min_y))
        };

        let upright = render(&img, &cfg, &fonts).unwrap();
        let (uw, uh) = bbox(&upright);
        assert!(uw > uh, "upright should be wide: w={uw} h={uh}");

        cfg.rotation = 90.0;
        let rotated = render(&img, &cfg, &fonts).unwrap();
        let (rw, rh) = bbox(&rotated);
        assert!(rh > rw, "rotated should be tall: w={rw} h={rh}");
    }
}
