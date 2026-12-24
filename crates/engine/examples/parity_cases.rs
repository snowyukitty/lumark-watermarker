//! Native half of `pnpm check:parity`.
//!
//! Renders a set of synthetic pictures the way export does and writes
//! inputs and results to the folder given as the first argument. The
//! Node half feeds the same inputs to the committed WASM engine and
//! compares every byte.

use std::fs;
use std::path::Path;

use image::{Rgba, RgbaImage};
use lumark_engine::compose::draw_marks;
use lumark_engine::fonts::Fonts;
use lumark_engine::image_overlay::ImageWatermarkConfig;
use lumark_engine::visible::{TileConfig, WatermarkPosition};
use lumark_engine::{InkMode, ToneMap, VisibleConfig};

/// Bright sky, dark ground and a busy strip between them.
fn scene(width: u32, height: u32) -> RgbaImage {
    RgbaImage::from_fn(width, height, |x, y| {
        let (fx, fy) = (x * 1000 / width, y * 1000 / height);
        let noise = ((fx / 9 * 37 + fy / 7 * 91) % 97) as u8;
        match fy {
            0..=399 => Rgba([200 + (fy / 10) as u8, 220, 245, 255]),
            400..=599 => Rgba([noise * 2, 60 + noise, noise, 255]),
            _ => Rgba([20 + (fx / 40) as u8, 24, 34, 255]),
        }
    })
}

fn logo() -> RgbaImage {
    RgbaImage::from_fn(120, 80, |x, y| {
        let inside = (x as i32 - 60).pow(2) + (y as i32 - 40).pow(2) < 1500;
        Rgba([250, 120, 40, if inside { 255 } else { 40 }])
    })
}

fn cases() -> Vec<(&'static str, VisibleConfig)> {
    let auto = VisibleConfig {
        visible_mark_text: "© Snow Studio".into(),
        font_size: 34,
        opacity: 75,
        ink: InkMode::Auto,
        position: WatermarkPosition::BottomRight,
        ..Default::default()
    };
    let fixed = VisibleConfig {
        ink: InkMode::Fixed,
        color: "#e23b5a".into(),
        ..auto.clone()
    };
    vec![
        ("auto ink on dark", auto.clone()),
        ("auto ink on bright", VisibleConfig { position: WatermarkPosition::TopLeft, ..auto.clone() }),
        (
            "auto ink on a busy area, dragged and turned",
            VisibleConfig {
                position: WatermarkPosition::Custom { x: 0.37, y: 0.51 },
                rotation: -23.0,
                font_size: 71,
                ..auto.clone()
            },
        ),
        (
            "auto ink, repeated Japanese",
            VisibleConfig {
                visible_mark_text: "無断転載禁止".into(),
                rotation: -30.0,
                tile: TileConfig { enabled: true, spacing: 90 },
                ..auto.clone()
            },
        ),
        (
            "outlined Simplified Chinese, two lines",
            VisibleConfig {
                visible_mark_text: "仅供验证使用\n2026-12-24".into(),
                stroke_width: 3,
                stroke_opacity: 60,
                position: WatermarkPosition::Center,
                ..fixed.clone()
            },
        ),
        (
            "fixed colour, repeated",
            VisibleConfig {
                visible_mark_text: "SAMPLE".into(),
                rotation: 45.0,
                tile: TileConfig { enabled: true, spacing: 40 },
                ..fixed
            },
        ),
        (
            "larger than the picture",
            VisibleConfig { font_size: 400, position: WatermarkPosition::Center, ..auto.clone() },
        ),
        (
            "turned and larger than the picture",
            VisibleConfig { font_size: 400, rotation: 40.0, position: WatermarkPosition::Center, ..auto },
        ),
    ]
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let out = std::env::args().nth(1).ok_or("usage: parity_cases <folder>")?;
    let out = Path::new(&out);
    fs::create_dir_all(out)?;

    let fonts = Fonts::load()?;
    let logo = logo();
    fs::write(out.join("logo.rgba"), logo.as_raw())?;
    let logo_config = ImageWatermarkConfig {
        enabled: true,
        position: WatermarkPosition::CenterLeft,
        ..Default::default()
    };

    // An odd size with an original three times larger, so the tone map
    // and the canvas disagree about rounding as they do in the app.
    let sizes = [((1997, 1331), (601, 401)), ((900, 1600), (900, 1600))];
    let mut list = Vec::new();
    for (size_index, (original, canvas)) in sizes.into_iter().enumerate() {
        let tone = ToneMap::from_image(&scene(original.0, original.1));
        let source = scene(canvas.0, canvas.1);
        fs::write(out.join(format!("source-{size_index}.rgba")), source.as_raw())?;
        fs::write(out.join(format!("tone-{size_index}.bin")), tone.to_bytes())?;
        for (i, (name, visible)) in cases().into_iter().enumerate() {
            let with_logo = i % 2 == 0;
            let mut image = source.clone();
            let layer = with_logo.then_some((&logo, &logo_config));
            draw_marks(&mut image, &visible, layer, &fonts, Some(&tone))?;
            let expected = format!("expected-{size_index}-{i}.rgba");
            fs::write(out.join(&expected), image.as_raw())?;
            list.push(serde_json::json!({
                "name": format!("{name} ({} x {})", canvas.0, canvas.1),
                "width": canvas.0,
                "height": canvas.1,
                "source": format!("source-{size_index}.rgba"),
                "tone": format!("tone-{size_index}.bin"),
                "expected": expected,
                "visible": visible,
                "logo": with_logo.then_some(&logo_config),
            }));
        }
    }
    let manifest = serde_json::json!({
        "logo": { "file": "logo.rgba", "width": logo.width(), "height": logo.height() },
        "cases": list,
    });
    fs::write(out.join("cases.json"), serde_json::to_vec_pretty(&manifest)?)?;
    Ok(())
}
