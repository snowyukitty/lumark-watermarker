use std::error::Error;
use std::path::PathBuf;

use image::{DynamicImage, Rgba, RgbaImage};
use lumark_engine::export::{encode_to_path, OutputFormat};
use lumark_engine::fonts::Fonts;
use lumark_engine::visible::{render, VisibleConfig, WatermarkPosition};

fn main() -> Result<(), Box<dyn Error>> {
    let out_dir = PathBuf::from("target/lumark-release-image-qa");
    std::fs::create_dir_all(&out_dir)?;

    let source = sample_image(1200, 800);
    let source_path = out_dir.join("source-sample.png");
    source.save(&source_path)?;

    let source_dynamic = DynamicImage::ImageRgba8(source.clone());
    let fonts = Fonts::load()?;

    let cases = [
        (
            "latin-rotation-low-opacity.png",
            OutputFormat::Png,
            VisibleConfig {
                visible_mark_text: "Lumark RC1\nPRIVATE REVIEW".to_string(),
                font_size: 58,
                color: "#FF4444".to_string(),
                opacity: 35,
                rotation: -25.0,
                position: WatermarkPosition::Center,
                margin: 24,
                ..Default::default()
            },
        ),
        (
            "cjk-center.jpg",
            OutputFormat::Jpg,
            VisibleConfig {
                visible_mark_text: "僅供 RC1 測試使用".to_string(),
                font_size: 66,
                color: "#1A1A1A".to_string(),
                opacity: 52,
                rotation: -18.0,
                position: WatermarkPosition::Center,
                margin: 24,
                ..Default::default()
            },
        ),
        (
            "multiline-bottom-right.webp",
            OutputFormat::Webp,
            VisibleConfig {
                visible_mark_text: "CONFIDENTIAL\n2026-05-19".to_string(),
                font_size: 44,
                color: "#F7F4EE".to_string(),
                opacity: 68,
                rotation: 0.0,
                position: WatermarkPosition::BottomRight,
                margin: 32,
                ..Default::default()
            },
        ),
    ];

    println!("[lumark-qa] source: {}", source_path.display());
    for (filename, format, config) in cases {
        let font = fonts.font_for(&config.visible_mark_text)?;
        let bold_font = fonts.bold_font_for(&config.visible_mark_text);
        let rendered = render(&source_dynamic, &config, font, bold_font)?;
        assert_changed(&source, &rendered, filename)?;

        let out_path = out_dir.join(filename);
        let _ = std::fs::remove_file(&out_path);
        encode_to_path(&rendered, &out_path, format, 92)?;
        validate_written_image(&out_path, 1200, 800)?;
        println!("[lumark-qa] wrote: {}", out_path.display());
    }

    println!(
        "[lumark-qa] done. Open '{}' and compare source vs outputs.",
        out_dir.display()
    );
    Ok(())
}

fn sample_image(w: u32, h: u32) -> RgbaImage {
    let mut img = RgbaImage::new(w, h);
    for y in 0..h {
        for x in 0..w {
            let fx = x as f32 / (w - 1) as f32;
            let fy = y as f32 / (h - 1) as f32;
            let r = (232.0 - fx * 74.0 + fy * 18.0).round() as u8;
            let g = (218.0 - fy * 82.0 + fx * 22.0).round() as u8;
            let b = (188.0 + fx * 48.0 + fy * 34.0).round() as u8;
            img.put_pixel(x, y, Rgba([r, g, b, 255]));
        }
    }

    // Add high-contrast areas so opacity, rotation, and placement are
    // easy to evaluate by eye without relying on any external assets.
    fill_rect(&mut img, 64, 64, 360, 220, Rgba([244, 242, 236, 255]));
    fill_rect(&mut img, 92, 94, 300, 48, Rgba([44, 47, 54, 255]));
    fill_rect(&mut img, 92, 166, 210, 24, Rgba([160, 78, 68, 255]));
    fill_rect(&mut img, 760, 508, 340, 172, Rgba([38, 43, 49, 255]));
    fill_rect(&mut img, 792, 544, 276, 36, Rgba([232, 226, 214, 255]));
    fill_rect(&mut img, 792, 604, 190, 22, Rgba([126, 151, 137, 255]));

    img
}

fn fill_rect(img: &mut RgbaImage, x0: u32, y0: u32, w: u32, h: u32, color: Rgba<u8>) {
    let x1 = (x0 + w).min(img.width());
    let y1 = (y0 + h).min(img.height());
    for y in y0..y1 {
        for x in x0..x1 {
            img.put_pixel(x, y, color);
        }
    }
}

fn assert_changed(source: &RgbaImage, rendered: &RgbaImage, label: &str) -> Result<(), String> {
    let changed = source
        .pixels()
        .zip(rendered.pixels())
        .filter(|(a, b)| a.0 != b.0)
        .count();
    if changed < 500 {
        return Err(format!(
            "{label} changed only {changed} pixels; watermark render looks suspicious"
        ));
    }
    Ok(())
}

fn validate_written_image(path: &PathBuf, expected_w: u32, expected_h: u32) -> Result<(), String> {
    let meta =
        std::fs::metadata(path).map_err(|e| format!("{} was not written: {e}", path.display()))?;
    if meta.len() < 1_000 {
        return Err(format!(
            "{} is suspiciously small ({} bytes)",
            path.display(),
            meta.len()
        ));
    }

    let decoded =
        image::open(path).map_err(|e| format!("{} is not decodable: {e}", path.display()))?;
    if decoded.width() != expected_w || decoded.height() != expected_h {
        return Err(format!(
            "{} dimensions changed: got {}x{}, expected {}x{}",
            path.display(),
            decoded.width(),
            decoded.height(),
            expected_w,
            expected_h
        ));
    }
    Ok(())
}
