use clap::Parser;
use image::RgbaImage;
use lumark_engine::export::{
    build_output_path, encode_to_path, ExportConfig, FilenameRule, OutputFormat,
};
use lumark_engine::fonts::Fonts;
use lumark_engine::image_overlay::{render_image_overlay, ImageWatermarkConfig};
use lumark_engine::steganography::lsb_embed;
use lumark_engine::visible::{render, TileConfig, VisibleConfig, WatermarkPosition};
use std::path::Path;
use std::process;

/// Lumark CLI — batch image watermarking with text, logo overlay,
/// invisible steganography, tile mode, and PDF output.
///
/// Examples:
///   lumark --overlay logo.png --text "© 2026" input/*.jpg
///   lumark --text SAMPLE --tile --rotation -30 -f pdf photos/*.png
///   lumark --overlay logo.png --hidden-text "ID:12345" -f png *.jpg
///   lumark --hidden-text "confidential" --text "DRAFT" photo.png
#[derive(Parser)]
#[command(name = "lumark", version, about)]
struct Cli {
    /// Input image files (PNG, JPG, WebP)
    #[arg(required = true)]
    inputs: Vec<String>,

    /// Output directory (default: ./lumark_output)
    #[arg(short, long, default_value = "lumark_output")]
    output: String,

    /// Output format: png, jpg, webp, pdf
    #[arg(short, long, default_value = "png")]
    format: String,

    /// JPG/PDF quality 1-100 (ignored for PNG/WebP)
    #[arg(long, default_value_t = 92)]
    quality: u32,

    // --- Image overlay ---
    /// Path to overlay image (PNG/WebP logo or signature)
    #[arg(long)]
    overlay: Option<String>,

    /// Overlay scale as % of natural size at 1000px reference (default: 100)
    #[arg(long, default_value_t = 100)]
    overlay_scale: u32,

    /// Overlay opacity 0-100 (default: 80)
    #[arg(long, default_value_t = 80)]
    overlay_opacity: u32,

    /// Overlay position: top-left, top-center, top-right, center-left,
    /// center, center-right, bottom-left, bottom-center, bottom-right
    #[arg(long, default_value = "bottom-right")]
    overlay_position: String,

    /// Overlay margin from edge (default: 24)
    #[arg(long, default_value_t = 24)]
    overlay_margin: u32,

    // --- Text watermark ---
    /// Visible watermark text (multi-line: use \n)
    #[arg(long)]
    text: Option<String>,

    /// Text font size at 1000px reference edge (default: 32)
    #[arg(long, default_value_t = 32)]
    font_size: u32,

    /// Text color as hex (default: #FF4444)
    #[arg(long, default_value = "#FF4444")]
    color: String,

    /// Text opacity 0-100 (default: 40)
    #[arg(long, default_value_t = 40)]
    text_opacity: u32,

    /// Text rotation in degrees (default: -25)
    #[arg(long, default_value_t = -25.0)]
    rotation: f32,

    /// Text position (same values as overlay_position, default: center)
    #[arg(long, default_value = "center")]
    text_position: String,

    /// Text margin from edge (default: 24)
    #[arg(long, default_value_t = 24)]
    text_margin: u32,

    // --- Tile mode ---
    /// Tile/repeat watermark text across the entire image
    #[arg(long)]
    tile: bool,

    /// Tile spacing at 1000px reference edge (default: 200)
    #[arg(long, default_value_t = 200)]
    tile_spacing: u32,

    // --- Invisible watermark (LSB steganography) ---
    /// Hidden text to embed via LSB steganography. Forces PNG output.
    #[arg(long)]
    hidden_text: Option<String>,
}

fn parse_position(s: &str) -> Result<WatermarkPosition, String> {
    match s {
        "top-left" => Ok(WatermarkPosition::TopLeft),
        "top-center" => Ok(WatermarkPosition::TopCenter),
        "top-right" => Ok(WatermarkPosition::TopRight),
        "center-left" => Ok(WatermarkPosition::CenterLeft),
        "center" => Ok(WatermarkPosition::Center),
        "center-right" => Ok(WatermarkPosition::CenterRight),
        "bottom-left" => Ok(WatermarkPosition::BottomLeft),
        "bottom-center" => Ok(WatermarkPosition::BottomCenter),
        "bottom-right" => Ok(WatermarkPosition::BottomRight),
        other => Err(format!("unknown position: {other}")),
    }
}

fn parse_format(s: &str) -> Result<OutputFormat, String> {
    match s.to_lowercase().as_str() {
        "png" => Ok(OutputFormat::Png),
        "jpg" | "jpeg" => Ok(OutputFormat::Jpg),
        "webp" => Ok(OutputFormat::Webp),
        "pdf" => Ok(OutputFormat::Pdf),
        other => Err(format!("unknown format: {other}")),
    }
}

fn main() {
    let cli = Cli::parse();

    let has_overlay = cli.overlay.is_some();
    let has_text = cli.text.as_ref().map_or(false, |t| !t.trim().is_empty());
    let has_hidden = cli
        .hidden_text
        .as_ref()
        .map_or(false, |t| !t.trim().is_empty());

    if !has_overlay && !has_text && !has_hidden {
        eprintln!("error: provide --overlay, --text, and/or --hidden-text");
        process::exit(1);
    }

    let format = match parse_format(&cli.format) {
        Ok(f) => f,
        Err(e) => {
            eprintln!("error: {e}");
            process::exit(1);
        }
    };

    // Hidden text forces PNG — LSB data is destroyed by lossy encoding.
    let effective_format = if has_hidden {
        OutputFormat::Png
    } else {
        format
    };
    if has_hidden && format != OutputFormat::Png {
        eprintln!(
            "note: --hidden-text forces PNG output (LSB data is destroyed by lossy encoding)"
        );
    }

    if let Err(e) = std::fs::create_dir_all(&cli.output) {
        eprintln!("error: cannot create output dir: {e}");
        process::exit(1);
    }

    let overlay_image: Option<RgbaImage> = if let Some(ref path) = cli.overlay {
        match image::open(path) {
            Ok(img) => Some(img.to_rgba8()),
            Err(e) => {
                eprintln!("error: cannot open overlay image {path}: {e}");
                process::exit(1);
            }
        }
    } else {
        None
    };

    let overlay_config = ImageWatermarkConfig {
        enabled: has_overlay,
        opacity: cli.overlay_opacity,
        scale: cli.overlay_scale,
        position: parse_position(&cli.overlay_position).unwrap_or_else(|e| {
            eprintln!("error: {e}");
            process::exit(1);
        }),
        margin: cli.overlay_margin,
    };

    let fonts = Fonts::load().unwrap_or_else(|e| {
        eprintln!("error: font load: {e}");
        process::exit(1);
    });

    let text = cli.text.as_deref().unwrap_or("").replace("\\n", "\n");

    let visible_config = VisibleConfig {
        visible_mark_text: text.clone(),
        font_size: cli.font_size,
        color: cli.color.clone(),
        opacity: cli.text_opacity,
        rotation: cli.rotation,
        position: parse_position(&cli.text_position).unwrap_or_else(|e| {
            eprintln!("error: {e}");
            process::exit(1);
        }),
        margin: cli.text_margin,
        tile: TileConfig {
            enabled: cli.tile,
            spacing: cli.tile_spacing,
        },
        ..Default::default()
    };

    let export_config = ExportConfig {
        output_dir: cli.output.clone(),
        format: effective_format,
        quality: cli.quality,
        preserve_exif: false,
        filename_rule: FilenameRule::OriginalLumark,
        filename_custom: String::new(),
    };

    let (font, bold_font) = if has_text {
        let f = fonts.font_for(&text).unwrap_or_else(|e| {
            eprintln!("error: {e}");
            process::exit(1);
        });
        (Some(f), fonts.bold_font_for(&text))
    } else {
        (None, None)
    };

    let total = cli.inputs.len();
    let mut ok = 0usize;

    for (i, input) in cli.inputs.iter().enumerate() {
        eprint!("[{}/{}] {input} ... ", i + 1, total);

        let source = match image::open(input) {
            Ok(img) => img,
            Err(e) => {
                eprintln!("SKIP ({e})");
                continue;
            }
        };

        let mut canvas = source.to_rgba8();

        // Step 1: image overlay
        if has_overlay {
            if let Err(e) = render_image_overlay(
                &mut canvas,
                overlay_image.as_ref().unwrap(),
                &overlay_config,
            ) {
                eprintln!("FAIL overlay ({e})");
                continue;
            }
        }

        // Step 2: text watermark
        let mut rendered = if has_text {
            let src = image::DynamicImage::ImageRgba8(canvas);
            match render(&src, &visible_config, font.unwrap(), bold_font) {
                Ok(img) => img,
                Err(e) => {
                    eprintln!("FAIL text ({e})");
                    continue;
                }
            }
        } else {
            canvas
        };

        // Step 3: invisible watermark (LSB steganography)
        if has_hidden {
            let hidden = cli.hidden_text.as_deref().unwrap();
            if let Err(e) = lsb_embed(&mut rendered, hidden) {
                eprintln!("FAIL hidden ({e})");
                continue;
            }
        }

        // Step 4: encode
        let out_path = match build_output_path(Path::new(input), &export_config, effective_format) {
            Ok(p) => p,
            Err(e) => {
                eprintln!("FAIL path ({e})");
                continue;
            }
        };

        let out_path = match encode_to_path(&rendered, &out_path, effective_format, cli.quality) {
            Ok(path) => path,
            Err(e) => {
                eprintln!("FAIL encode ({e})");
                continue;
            }
        };

        eprintln!("OK → {}", out_path.display());
        ok += 1;
    }

    eprintln!("\nDone: {ok}/{total} succeeded");
    if ok < total {
        process::exit(1);
    }
}
