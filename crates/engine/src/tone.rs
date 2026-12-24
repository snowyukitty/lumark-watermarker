//! Automatic ink: light or dark, whichever reads on this picture.
//!
//! One batch usually mixes snow scenes, night shots and busy foliage, so
//! no single colour works for all of it. In [`InkMode::Auto`] the engine
//! looks at the area under the mark, picks paper white or near-black,
//! and adds a soft contrast edge only as strong as the background needs.
//!
//! ## Why preview and export always agree
//!
//! The choice must not depend on render size, or a borderline picture
//! could preview in white and export in black. So it is made from a
//! [`ToneMap`]: a small brightness grid computed once from the original
//! file by native code. The preview is handed the same grid, and both
//! sides look up the mark's area in the same canonical coordinates.
//!
//! [`InkMode::Auto`]: crate::visible::InkMode::Auto

use image::{Rgba, RgbaImage};

/// Cells along each side of the grid.
const CELLS: u32 = 32;

/// Bytes before the cell values in the flat form.
const HEADER: usize = 10;

pub const LIGHT_INK: Rgba<u8> = Rgba([255, 255, 255, 255]);
pub const DARK_INK: Rgba<u8> = Rgba([18, 18, 20, 255]);

/// Mean brightness at which the ink turns dark. Above the midpoint
/// because light marks read better than dark ones on mid-tones.
const DARK_FROM: f64 = 152.0;

/// Brightness gap between ink and background that needs no help, and the
/// gap at which the contrast edge reaches full strength.
const CLEAR_GAP: f64 = 165.0;
const POOR_GAP: f64 = 70.0;

/// Mean brightness and variation of a picture on a coarse grid.
#[derive(Debug, Clone, PartialEq)]
pub struct ToneMap {
    /// Size of the original picture, for resolution-independent layout.
    pub width: u32,
    pub height: u32,
    cols: u32,
    rows: u32,
    mean: Vec<u8>,
    spread: Vec<u8>,
}

/// The ink chosen for one mark.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Ink {
    pub light: bool,
    /// Strength of the contrast edge, 0 (none needed) to 1.
    pub edge: f32,
}

impl Ink {
    /// The chosen side on a background with this mean and spread. The
    /// edge grows as the least favourable part of the background gets
    /// closer to the ink.
    fn on(light: bool, mean: f64, spread: f64) -> Self {
        let gap = if light {
            255.0 - (mean + spread)
        } else {
            mean - spread - DARK_INK.0[0] as f64
        };
        let need = ((CLEAR_GAP - gap) / (CLEAR_GAP - POOR_GAP)).clamp(0.0, 1.0);
        Ink { light, edge: need as f32 }
    }

    pub fn fill(self) -> Rgba<u8> {
        if self.light { LIGHT_INK } else { DARK_INK }
    }

    pub fn edge_color(self) -> Rgba<u8> {
        if self.light { DARK_INK } else { LIGHT_INK }
    }
}

/// An area in fractions of the picture, 0 to 1.
#[derive(Debug, Clone, Copy)]
pub struct Area {
    pub left: f64,
    pub top: f64,
    pub right: f64,
    pub bottom: f64,
}

/// Gamma-encoded luma in integer arithmetic, over white where the
/// picture is transparent (the same background JPG export uses).
fn luma(p: &Rgba<u8>) -> u64 {
    let [r, g, b, a] = p.0.map(u64::from);
    let opaque = (r * 299 + g * 587 + b * 114) / 1000;
    (opaque * a + 255 * (255 - a)) / 255
}

impl ToneMap {
    pub fn from_image(image: &RgbaImage) -> Self {
        let (w, h) = image.dimensions();
        let (cols, rows) = (CELLS.min(w).max(1), CELLS.min(h).max(1));
        let cells = (cols * rows) as usize;
        let (mut sum, mut squares, mut count) =
            (vec![0u64; cells], vec![0u64; cells], vec![0u64; cells]);

        let column: Vec<usize> = (0..w)
            .map(|x| (x as u64 * cols as u64 / w as u64) as usize)
            .collect();
        for (y, pixels) in image.rows().enumerate() {
            let row = (y as u64 * rows as u64 / h as u64) as usize * cols as usize;
            for (pixel, col) in pixels.zip(&column) {
                let value = luma(pixel);
                sum[row + col] += value;
                squares[row + col] += value * value;
                count[row + col] += 1;
            }
        }

        let (mut mean, mut spread) = (Vec::with_capacity(cells), Vec::with_capacity(cells));
        for i in 0..cells {
            let n = count[i].max(1);
            let average = sum[i] as f64 / n as f64;
            let variance = (squares[i] as f64 / n as f64 - average * average).max(0.0);
            mean.push(average.round() as u8);
            spread.push(variance.sqrt().round().min(255.0) as u8);
        }
        ToneMap { width: w, height: h, cols, rows, mean, spread }
    }

    /// Flat form for the trip through the webview: width and height as
    /// little-endian `u32`, columns, rows, every mean, every spread.
    pub fn to_bytes(&self) -> Vec<u8> {
        let mut bytes = Vec::with_capacity(HEADER + self.mean.len() * 2);
        bytes.extend(self.width.to_le_bytes());
        bytes.extend(self.height.to_le_bytes());
        bytes.extend([self.cols as u8, self.rows as u8]);
        bytes.extend(&self.mean);
        bytes.extend(&self.spread);
        bytes
    }

    pub fn from_bytes(bytes: &[u8]) -> Result<Self, String> {
        let malformed = || format!("Tone map is malformed ({} bytes)", bytes.len());
        if bytes.len() < HEADER {
            return Err(malformed());
        }
        let number = |at: usize| u32::from_le_bytes(bytes[at..at + 4].try_into().unwrap());
        let (width, height) = (number(0), number(4));
        let (cols, rows) = (bytes[8] as u32, bytes[9] as u32);
        let cells = (cols * rows) as usize;
        if width == 0 || height == 0 || cells == 0 || bytes.len() != HEADER + cells * 2 {
            return Err(malformed());
        }
        Ok(ToneMap {
            width,
            height,
            cols,
            rows,
            mean: bytes[HEADER..HEADER + cells].to_vec(),
            spread: bytes[HEADER + cells..].to_vec(),
        })
    }

    /// Mean brightness and standard deviation inside `area`, weighting
    /// each cell by how much of it the area covers. An area off the
    /// picture is measured at the nearest edge.
    fn measure(&self, area: Area) -> (f64, f64) {
        let axis = |from: f64, to: f64, cells: u32| {
            let from = (from * cells as f64).clamp(0.0, cells as f64 - 0.01);
            let to = (to * cells as f64).clamp(from + 0.01, cells as f64);
            (from, to)
        };
        let (left, right) = axis(area.left, area.right, self.cols);
        let (top, bottom) = axis(area.top, area.bottom, self.rows);

        let (mut weight, mut mean, mut squares) = (0.0, 0.0, 0.0);
        for row in top as u32..(bottom.ceil() as u32).min(self.rows) {
            let tall = bottom.min(row as f64 + 1.0) - top.max(row as f64);
            for col in left as u32..(right.ceil() as u32).min(self.cols) {
                let wide = right.min(col as f64 + 1.0) - left.max(col as f64);
                let share = tall * wide;
                let i = (row * self.cols + col) as usize;
                let (m, s) = (self.mean[i] as f64, self.spread[i] as f64);
                weight += share;
                mean += share * m;
                squares += share * (m * m + s * s);
            }
        }
        let mean = mean / weight;
        (mean, (squares / weight - mean * mean).max(0.0).sqrt())
    }

    /// Choose the ink for a mark covering `area`.
    pub fn ink_for(&self, area: Area) -> Ink {
        let (mean, spread) = self.measure(area);
        Ink::on(mean < DARK_FROM, mean, spread)
    }

    /// Like [`ToneMap::ink_for`], but keeps the `preferred` side unless
    /// the area clearly calls for the other one. Used for repeated marks,
    /// where flipping on small differences would look noisy.
    pub fn ink_near(&self, area: Area, preferred: Ink) -> Ink {
        const MARGIN: f64 = 24.0;
        let (mean, spread) = self.measure(area);
        let threshold = if preferred.light { DARK_FROM + MARGIN } else { DARK_FROM - MARGIN };
        Ink::on(mean < threshold, mean, spread)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const WHOLE: Area = Area { left: 0.0, top: 0.0, right: 1.0, bottom: 1.0 };

    fn flat(value: u8) -> ToneMap {
        ToneMap::from_image(&RgbaImage::from_pixel(200, 100, Rgba([value, value, value, 255])))
    }

    #[test]
    fn dark_pictures_get_light_ink_and_bright_ones_dark_ink() {
        let night = flat(20).ink_for(WHOLE);
        assert_eq!(night, Ink { light: true, edge: 0.0 });
        let snow = flat(245).ink_for(WHOLE);
        assert_eq!(snow, Ink { light: false, edge: 0.0 });
    }

    #[test]
    fn mid_tones_and_busy_areas_get_a_stronger_edge() {
        let checker = RgbaImage::from_fn(200, 100, |x, y| {
            let v = if (x / 3 + y / 3) % 2 == 0 { 15 } else { 185 };
            Rgba([v, v, v, 255])
        });
        let busy = ToneMap::from_image(&checker).ink_for(WHOLE);
        let calm = flat(100).ink_for(WHOLE);
        assert!(busy.light && calm.light);
        assert!(busy.edge > calm.edge + 0.3, "{} vs {}", busy.edge, calm.edge);
        assert!(flat(150).ink_for(WHOLE).edge > 0.5);
    }

    #[test]
    fn only_the_area_under_the_mark_counts() {
        let split = RgbaImage::from_fn(200, 100, |_, y| {
            let v = if y < 50 { 240 } else { 25 };
            Rgba([v, v, v, 255])
        });
        let map = ToneMap::from_image(&split);
        assert!(!map.ink_for(Area { bottom: 0.4, ..WHOLE }).light);
        assert!(map.ink_for(Area { top: 0.6, ..WHOLE }).light);
        // Dragged past the edge: judged by the nearest part of the picture.
        assert!(map.ink_for(Area { top: 1.1, bottom: 1.3, ..WHOLE }).light);
    }

    #[test]
    fn transparent_areas_count_as_white() {
        let clear = RgbaImage::from_pixel(40, 40, Rgba([0, 0, 0, 0]));
        assert!(!ToneMap::from_image(&clear).ink_for(WHOLE).light);
    }

    #[test]
    fn survives_the_trip_through_bytes() {
        let image = RgbaImage::from_fn(97, 61, |x, y| Rgba([(x * 2) as u8, (y * 3) as u8, 90, 255]));
        let map = ToneMap::from_image(&image);
        assert_eq!(ToneMap::from_bytes(&map.to_bytes()).unwrap(), map);
        assert!(ToneMap::from_bytes(&map.to_bytes()[..40]).is_err());
        assert!(ToneMap::from_bytes(&[]).is_err());
    }

    #[test]
    fn tiny_pictures_work() {
        let map = ToneMap::from_image(&RgbaImage::from_pixel(1, 3, Rgba([9, 9, 9, 255])));
        assert!(map.ink_for(WHOLE).light);
    }
}
