//! An 8-bit coverage mask and the three operations the mark needs:
//! growing an outline around it, rotating it, and reading it back.
//!
//! Working on coverage instead of coloured pixels keeps colours exact.
//! Rotating an RGBA buffer blends glyph edges with transparent black and
//! leaves a dark fringe around light text.
//!
//! Trigonometry runs in `f64` and is rounded to `f32` before use: the
//! last bit of `sin` can differ between the native and WASM maths
//! libraries, and the rounding hides it.

#[derive(Clone)]
pub struct Mask {
    pub width: u32,
    pub height: u32,
    pub data: Vec<u8>,
}

/// How far a mark reaches from its centre once rotated, as half extents.
pub fn rotated_half_extents(width: f32, height: f32, degrees: f32) -> (f32, f32) {
    let (sin, cos) = sin_cos(degrees);
    let (sin, cos) = (sin.abs(), cos.abs());
    (
        (width * cos + height * sin) / 2.0,
        (width * sin + height * cos) / 2.0,
    )
}

pub fn sin_cos(degrees: f32) -> (f32, f32) {
    let (sin, cos) = (degrees as f64).to_radians().sin_cos();
    (sin as f32, cos as f32)
}

impl Mask {
    pub fn new(width: u32, height: u32) -> Self {
        Mask {
            width,
            height,
            data: vec![0; width as usize * height as usize],
        }
    }

    pub fn get(&self, x: i32, y: i32) -> u8 {
        if x < 0 || y < 0 || x >= self.width as i32 || y >= self.height as i32 {
            0
        } else {
            self.data[y as usize * self.width as usize + x as usize]
        }
    }

    /// Set a pixel to `value` unless it already holds more.
    pub fn raise(&mut self, x: i32, y: i32, value: u8) {
        if x >= 0 && y >= 0 && x < self.width as i32 && y < self.height as i32 {
            let pixel = &mut self.data[y as usize * self.width as usize + x as usize];
            *pixel = (*pixel).max(value);
        }
    }

    /// Map each pixel's distance from the shape (0 inside it) to a new
    /// coverage value.
    pub fn map_distance(&self, value_at: impl Fn(f32) -> f32) -> Mask {
        let squared = self.squared_distance();
        Mask {
            width: self.width,
            height: self.height,
            data: squared
                .iter()
                .map(|d| (value_at(d.sqrt()).clamp(0.0, 1.0) * 255.0).round() as u8)
                .collect(),
        }
    }

    /// Exact squared Euclidean distance to the shape (Felzenszwalb and
    /// Huttenlocher), linear in the number of pixels. Partly covered
    /// pixels start at their sub-pixel distance, which keeps outlines
    /// smooth.
    fn squared_distance(&self) -> Vec<f32> {
        const FAR: f32 = 1e12;
        let (w, h) = (self.width as usize, self.height as usize);
        let mut grid: Vec<f32> = self
            .data
            .iter()
            .map(|&coverage| match coverage {
                0 => FAR,
                255 => 0.0,
                partial => {
                    let outside = (0.5 - partial as f32 / 255.0).max(0.0);
                    outside * outside
                }
            })
            .collect();

        let mut scratch = LowerEnvelope::new(w.max(h));
        let mut column = vec![0.0; h];
        for x in 0..w {
            for y in 0..h {
                column[y] = grid[y * w + x];
            }
            scratch.transform(&mut column);
            for y in 0..h {
                grid[y * w + x] = column[y];
            }
        }
        for row in grid.chunks_exact_mut(w.max(1)) {
            scratch.transform(row);
        }
        grid
    }

    /// Rotate clockwise around the mask's centre into a new mask that
    /// just fits the result.
    pub fn rotate(&self, degrees: f32) -> Mask {
        let turn = Turn::new(self.width, self.height, degrees);
        let mut out = Mask::new(turn.width, turn.height);
        for (y, row) in out.data.chunks_exact_mut(turn.width as usize).enumerate() {
            for (x, pixel) in row.iter_mut().enumerate() {
                *pixel = turn.coverage(self, x as u32, y as u32);
            }
        }
        out
    }

    fn sample(&self, x: f32, y: f32) -> u8 {
        let (left, top) = (x.floor(), y.floor());
        let (fx, fy) = (x - left, y - top);
        let (left, top) = (left as i32, top as i32);
        let at = |dx, dy| self.get(left + dx, top + dy) as f32;
        let upper = at(0, 0) * (1.0 - fx) + at(1, 0) * fx;
        let lower = at(0, 1) * (1.0 - fx) + at(1, 1) * fx;
        (upper * (1.0 - fy) + lower * fy).round() as u8
    }
}

/// A rotation of a mask, read pixel by pixel. A long line of text needs
/// little memory upright but gigabytes as a rotated box, so large marks
/// are read through this instead of being rotated up front.
pub struct Turn {
    pub width: u32,
    pub height: u32,
    sin: f32,
    cos: f32,
    from: (f32, f32),
    to: (f32, f32),
}

impl Turn {
    pub fn new(width: u32, height: u32, degrees: f32) -> Self {
        let (sin, cos) = sin_cos(degrees);
        let (half_w, half_h) = rotated_half_extents(width as f32, height as f32, degrees);
        // Keep the parity of the source size so the centre stays on the
        // same half pixel and the mark does not shift.
        let fit = |half: f32, source: u32| {
            let size = (half * 2.0).ceil() as u32 + 2;
            size + (size ^ source) % 2
        };
        let centre = |w: u32, h: u32| (w as f32 / 2.0 - 0.5, h as f32 / 2.0 - 0.5);
        let (out_w, out_h) = (fit(half_w, width), fit(half_h, height));
        Turn {
            width: out_w,
            height: out_h,
            sin,
            cos,
            from: centre(width, height),
            to: centre(out_w, out_h),
        }
    }

    /// Coverage at pixel (`x`, `y`) of the rotated mask.
    pub fn coverage(&self, mask: &Mask, x: u32, y: u32) -> u8 {
        let (dx, dy) = (x as f32 - self.to.0, y as f32 - self.to.1);
        mask.sample(
            self.from.0 + dx * self.cos + dy * self.sin,
            self.from.1 - dx * self.sin + dy * self.cos,
        )
    }
}

/// Reusable buffers for the one-dimensional distance transform.
struct LowerEnvelope {
    input: Vec<f32>,
    parabola: Vec<usize>,
    start: Vec<f32>,
}

impl LowerEnvelope {
    fn new(len: usize) -> Self {
        LowerEnvelope {
            input: Vec::with_capacity(len),
            parabola: vec![0; len],
            start: vec![0.0; len + 1],
        }
    }

    fn transform(&mut self, line: &mut [f32]) {
        self.input.clear();
        self.input.extend_from_slice(line);
        let f = &self.input;
        let height = |q: usize| f[q] as f64 + (q * q) as f64;

        let mut k = 0usize;
        self.parabola[0] = 0;
        self.start[0] = f32::NEG_INFINITY;
        self.start[1] = f32::INFINITY;
        for q in 1..f.len() {
            loop {
                let p = self.parabola[k];
                let crossing = ((height(q) - height(p)) / (2.0 * (q - p) as f64)) as f32;
                if crossing <= self.start[k] && k > 0 {
                    k -= 1;
                    continue;
                }
                k += 1;
                self.start[k] = crossing;
                self.parabola[k] = q;
                self.start[k + 1] = f32::INFINITY;
                break;
            }
        }

        let mut k = 0usize;
        for (q, out) in line.iter_mut().enumerate() {
            while self.start[k + 1] < q as f32 {
                k += 1;
            }
            let p = self.parabola[k];
            let d = q as f32 - p as f32;
            *out = d * d + f[p];
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dot(size: u32, x: i32, y: i32) -> Mask {
        let mut mask = Mask::new(size, size);
        mask.raise(x, y, 255);
        mask
    }

    #[test]
    fn distance_matches_brute_force() {
        let mut mask = dot(23, 4, 5);
        mask.raise(17, 9, 255);
        mask.raise(11, 20, 255);
        let fast = mask.squared_distance();
        for y in 0..23i32 {
            for x in 0..23i32 {
                let slow = [(4, 5), (17, 9), (11, 20)]
                    .iter()
                    .map(|(px, py)| (x - px).pow(2) + (y - py).pow(2))
                    .min()
                    .unwrap() as f32;
                assert_eq!(fast[(y * 23 + x) as usize], slow, "at {x},{y}");
            }
        }
    }

    #[test]
    fn outline_is_round() {
        // The old outline stamped the text on a square grid, so its
        // corners reached 1.4 times further than its sides.
        let ring = dot(41, 20, 20).map_distance(|d| 8.5 - d);
        assert_eq!(ring.get(28, 20), 128);
        assert_eq!(ring.get(27, 27), 0, "a square outline would cover the corner");
        assert_eq!(ring.get(25, 25), 255);
    }

    #[test]
    fn rotation_keeps_the_centre_and_the_ink() {
        let mut mask = Mask::new(60, 20);
        for y in 5..15 {
            for x in 5..55 {
                mask.raise(x, y, 255);
            }
        }
        let ink = |m: &Mask| m.data.iter().map(|v| *v as f64).sum::<f64>();
        for degrees in [-30.0, 45.0, 90.0, 180.0] {
            let turned = mask.rotate(degrees);
            assert!((ink(&turned) / ink(&mask) - 1.0).abs() < 0.01, "{degrees}");
            let (cx, cy) = (turned.width as i32 / 2, turned.height as i32 / 2);
            assert_eq!(turned.get(cx, cy), 255);
            assert_eq!(turned.width % 2, mask.width % 2);
        }
        let turned = mask.rotate(90.0);
        assert!(turned.height > turned.width);
    }
}
