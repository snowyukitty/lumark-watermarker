//! Deterministic identical-input fixtures for native/WASM renderer comparison.
use image::{DynamicImage, Rgba, RgbaImage};
use lumark_engine::{
    fonts::Fonts,
    image_overlay::{render_image_overlay_with_dimensions, ImageWatermarkConfig},
    visible::{render, VisibleConfig, WatermarkPosition},
};
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let dir = std::path::Path::new("target/wasm-parity");
    std::fs::create_dir_all(dir)?;
    let source = RgbaImage::from_fn(320, 220, |x, y| {
        Rgba([
            (x % 256) as u8,
            (y % 256) as u8,
            100,
            if x < 50 { 80 } else { 255 },
        ])
    });
    let logo = RgbaImage::from_fn(40, 20, |x, y| Rgba([220, 80, 30, ((x + y) * 4) as u8]));
    std::fs::write(dir.join("source.rgba"), source.as_raw())?;
    std::fs::write(dir.join("logo.rgba"), logo.as_raw())?;
    let mut fonts = Fonts::load()?;
    fonts.latin_bold = None;
    let mut cases = Vec::new();
    for i in 0..12 {
        let config = VisibleConfig {
            visible_mark_text: if i == 11 {
                ""
            } else if i % 2 == 0 {
                "Lumark\nPRIVATE"
            } else {
                "僅供測試"
            }
            .into(),
            font_size: 100,
            rotation: if i % 3 == 0 { -27.0 } else { 0.0 },
            opacity: 67,
            stroke_width: if i % 3 == 1 { 3 } else { 0 },
            stroke_color: "#123456".into(),
            position: WatermarkPosition::Custom { x: 0.6, y: 0.4 },
            ..Default::default()
        };
        let mut config = config;
        config.tile.enabled = i == 8;
        let image_config = ImageWatermarkConfig {
            enabled: i >= 6,
            scale: 100,
            ..Default::default()
        };
        let logical = if i >= 9 {
            (400, 200)
        } else {
            logo.dimensions()
        };
        let mut pixels = source.clone();
        render_image_overlay_with_dimensions(&mut pixels, &logo, logical, &image_config)?;
        let expected = if config.visible_mark_text.is_empty() {
            pixels
        } else {
            render(
                &DynamicImage::ImageRgba8(pixels),
                &config,
                fonts.font_for(&config.visible_mark_text)?,
                None,
            )?
        };
        let filename = format!("expected-{i}.rgba");
        std::fs::write(dir.join(&filename), expected.as_raw())?;
        cases.push(serde_json::json!({"config":config,"imageConfig":image_config,"logical":logical,"expected":filename}));
    }
    std::fs::write(
        dir.join("manifest.json"),
        serde_json::to_vec_pretty(&cases)?,
    )?;
    println!("Generated {} native reference frames", cases.len());
    Ok(())
}
