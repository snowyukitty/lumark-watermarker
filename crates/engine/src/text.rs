//! Text layout and glyph coverage.
//!
//! Turns the mark's text into one 8-bit coverage mask. Everything the
//! renderer draws (fill, outline, contrast edge, rotation, tiles) starts
//! from that mask, so colour and opacity are applied exactly once.

use ab_glyph::{Font, FontVec, GlyphId, PxScale, ScaleFont};

use crate::fonts::{is_ignorable, Typeface};
use crate::mask::Mask;

/// Extra stroke thickness for a typeface that has no heavier weight, as
/// a fraction of the font size. It scales with the text: a fixed pixel
/// offset made marks thinner in a large export than in the preview.
const EMBOLDEN: f32 = 0.03;

/// Horizontal alignment of short lines inside the text block.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Align {
    Left,
    Center,
    Right,
}

struct PlacedGlyph<'a> {
    font: &'a FontVec,
    id: GlyphId,
    scale: PxScale,
    x: f32,
}

struct Line<'a> {
    glyphs: Vec<PlacedGlyph<'a>>,
    width: f32,
}

/// A measured text block. Line height equals the font size, and text
/// breaks only where the user typed a line break.
pub struct TextBlock<'a> {
    lines: Vec<Line<'a>>,
    pub width: f32,
    pub height: f32,
    font_px: f32,
    ascent: f32,
    embolden: f32,
}

impl<'a> TextBlock<'a> {
    pub fn new(typeface: &Typeface<'a>, font_px: f32, text: &str) -> Self {
        let primary = typeface.primary();
        // `font_px` is the ascent-to-descent height of the primary font.
        // Fallback fonts are drawn at the same em size as the primary.
        let em = font_px * units_per_em(primary) / primary.height_unscaled();

        let lines: Vec<Line> = text
            .split('\n')
            .map(|line| {
                let mut x = 0.0;
                let mut glyphs = Vec::new();
                for c in line.chars().filter(|c| !is_ignorable(*c)) {
                    let Some((font, id)) = typeface.glyph(c) else {
                        continue;
                    };
                    let scale =
                        PxScale::from(em * font.height_unscaled() / units_per_em(font));
                    glyphs.push(PlacedGlyph { font, id, scale, x });
                    x += font.as_scaled(scale).h_advance(id);
                }
                Line { glyphs, width: x }
            })
            .collect();

        TextBlock {
            width: lines.iter().fold(0.0, |w, l| l.width.max(w)),
            height: lines.len() as f32 * font_px,
            font_px,
            ascent: primary.as_scaled(PxScale::from(font_px)).ascent(),
            embolden: if typeface.embolden { font_px * EMBOLDEN } else { 0.0 },
            lines,
        }
    }

    /// Rasterise the block with `pad` empty pixels on every side. The
    /// block's top-left corner lands at (`pad`, `pad`).
    pub fn rasterize(&self, align: Align, pad: u32) -> Mask {
        let width = (self.width + self.embolden).ceil() as u32 + 1 + pad * 2;
        // Some glyphs reach below the descent line; leave them room.
        let height = (self.height + self.font_px * 0.2).ceil() as u32 + pad * 2;
        let mut mask = Mask::new(width, height);

        for (i, line) in self.lines.iter().enumerate() {
            let slack = self.width - line.width;
            let left = pad as f32
                + match align {
                    Align::Left => 0.0,
                    Align::Center => slack / 2.0,
                    Align::Right => slack,
                };
            let baseline = pad as f32 + i as f32 * self.font_px + self.ascent;
            for glyph in &line.glyphs {
                draw_glyph(&mut mask, glyph, left + glyph.x, baseline);
                if self.embolden > 0.0 {
                    draw_glyph(&mut mask, glyph, left + glyph.x + self.embolden, baseline);
                }
            }
        }
        mask
    }
}

fn units_per_em(font: &FontVec) -> f32 {
    font.units_per_em().unwrap_or(1000.0)
}

/// Draw one glyph. Overlapping passes keep the larger coverage, so they
/// never add up to more than the glyph itself.
fn draw_glyph(mask: &mut Mask, glyph: &PlacedGlyph, x: f32, baseline: f32) {
    let positioned = glyph
        .id
        .with_scale_and_position(glyph.scale, ab_glyph::point(x, baseline));
    let Some(outline) = glyph.font.outline_glyph(positioned) else {
        return; // a space
    };
    let bounds = outline.px_bounds();
    let (left, top) = (bounds.min.x as i32, bounds.min.y as i32);
    outline.draw(|gx, gy, coverage| {
        let value = (coverage.clamp(0.0, 1.0) * 255.0).round() as u8;
        mask.raise(left + gx as i32, top + gy as i32, value);
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fonts::Fonts;

    fn block_edges(mask: &Mask, rows: std::ops::Range<u32>) -> (u32, u32) {
        let mut edges = (mask.width, 0);
        for y in rows {
            for x in 0..mask.width {
                if mask.get(x as i32, y as i32) > 127 {
                    edges = (edges.0.min(x), edges.1.max(x));
                }
            }
        }
        edges
    }

    #[test]
    fn line_height_equals_font_size() {
        // Contract rule 6: line spacing = font height, no extra leading.
        let fonts = Fonts::load().unwrap();
        let face = fonts.typeface_for("A").unwrap();
        assert_eq!(TextBlock::new(&face, 40.0, "A\nB\nC").height, 120.0);
    }

    #[test]
    fn short_lines_follow_the_anchor_side() {
        // Contract rule 7: each line aligns within the block to match
        // the anchor's side.
        let fonts = Fonts::load().unwrap();
        let text = "WIDE LINE\nSHORT";
        let face = fonts.typeface_for(text).unwrap();
        let block = TextBlock::new(&face, 40.0, text);
        let measure = |align| {
            let mask = block.rasterize(align, 0);
            (block_edges(&mask, 0..40), block_edges(&mask, 40..80))
        };

        let (long, short) = measure(Align::Left);
        assert!(long.0.abs_diff(short.0) <= 3, "left edges: {long:?} {short:?}");

        let (long, short) = measure(Align::Right);
        assert!(long.1.abs_diff(short.1) <= 3, "right edges: {long:?} {short:?}");
        assert!(short.0 > long.0 + 20);

        let (long, short) = measure(Align::Center);
        let middle = |e: (u32, u32)| (e.0 + e.1) / 2;
        assert!(middle(long).abs_diff(middle(short)) <= 3, "{long:?} {short:?}");
    }

    #[test]
    fn glyph_weight_is_the_same_at_every_size() {
        // Coverage grows with the square of the size. A constant pixel
        // offset would break this and thin out large exports.
        let fonts = Fonts::load().unwrap();
        for text in ["Lumark 2026", "僅供驗證使用"] {
            let face = fonts.typeface_for(text).unwrap();
            let ink = |px: f32| {
                let mask = TextBlock::new(&face, px, text).rasterize(Align::Left, 2);
                mask.data.iter().map(|v| *v as f64).sum::<f64>() / (px * px) as f64
            };
            let ratio = ink(32.0) / ink(128.0);
            assert!((ratio - 1.0).abs() < 0.02, "{text}: {ratio}");
        }
    }
}
