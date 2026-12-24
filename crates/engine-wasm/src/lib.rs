//! WASM bindings for the Lumark visible-watermark engine.
//!
//! Compiled to a wasm32 module loaded by the frontend webview
//! and used to render the live editor preview without IPC.
//! Same `engine::visible::render` call the export pipeline uses,
//! so what the user sees in the editor IS what they get on
//! export — pixel for pixel, modulo source-resolution
//! differences.
//!
//! Why this exists (the long story is in
//! `docs/wysiwyg-contract.md`): every CSS / IPC alternative for
//! the live preview either had visible drift from the export
//! (different rasterizer) or unacceptable lag (IPC round-trip
//! per slider tick). Running the engine in the webview itself
//! resolves both at once — same code on both sides, zero IPC,
//! 60-fps editing achievable.

use ab_glyph::FontVec;
use image::RgbaImage;
use lumark_engine::compose::draw_marks;
use lumark_engine::fonts::Fonts;
use lumark_engine::image_overlay::ImageWatermarkConfig;
use lumark_engine::visible::compute_watermark_bbox;
use lumark_engine::{ToneMap, VisibleConfig};
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

thread_local! {
    static FONTS: RefCell<Option<Fonts>> = const { RefCell::new(None) };
    static WATERMARK_IMAGE: RefCell<Option<RgbaImage>> = const { RefCell::new(None) };
}

fn with_fonts<F, R>(f: F) -> Result<R, String>
where
    F: FnOnce(&Fonts) -> R,
{
    FONTS.with(|cell| {
        let mut slot = cell.borrow_mut();
        if slot.is_none() {
            *slot = Some(Fonts::load()?);
        }
        let fonts = slot.as_ref().expect("Fonts initialised above");
        Ok(f(fonts))
    })
}

/// Install optional Inter Bold bytes into the WASM font cache.
///
/// Native export can discover `Inter-Bold.ttf` from the resources
/// directory at runtime. WASM has no filesystem, so the frontend asks
/// Tauri for the same validated bytes once during bootstrap and calls
/// this function before `init_fonts()`. If the user has not provided a
/// drop-in, the frontend simply skips this call and both preview and
/// export use the built-in weight.
#[wasm_bindgen]
pub fn set_latin_bold_font(bytes: &[u8]) -> Result<(), JsValue> {
    let bold = FontVec::try_from_vec(bytes.to_vec())
        .map_err(|e| JsValue::from_str(&format!("Invalid Inter Bold font: {e}")))?;

    FONTS.with(|cell| {
        let mut slot = cell.borrow_mut();
        if slot.is_none() {
            *slot = Some(Fonts::load().map_err(|e| JsValue::from_str(&e))?);
        }
        let fonts = slot.as_mut().expect("Fonts initialised above");
        fonts.latin_bold = Some(bold);
        Ok(())
    })
}

/// Pre-warm the font cache. Optional but nice — call once on
/// app startup so the first real render doesn't pay
/// the (~10 ms) font-parse cost.
#[wasm_bindgen]
pub fn init_fonts() -> Result<(), JsValue> {
    with_fonts(|_| ()).map_err(|e| JsValue::from_str(&e))
}

/// Compute the watermark bounding box without rendering pixels.
/// Returns a JSON string `{"x":…,"y":…,"w":…,"h":…}` or `null`
/// for tile mode / empty text.
#[wasm_bindgen]
pub fn compute_bbox(
    image_w: u32,
    image_h: u32,
    config_json: &str,
) -> Result<JsValue, JsValue> {
    let config: VisibleConfig = serde_json::from_str(config_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid config JSON: {e}")))?;

    let bbox = with_fonts(|fonts| {
        compute_watermark_bbox(image_w, image_h, &config, fonts)
    })
    .map_err(|e| JsValue::from_str(&e))?;

    match bbox {
        Some((x, y, w, h)) => {
            let json = format!(r#"{{"x":{x},"y":{y},"w":{w},"h":{h}}}"#);
            Ok(JsValue::from_str(&json))
        }
        None => Ok(JsValue::NULL),
    }
}

/// Store a decoded RGBA overlay image in the WASM-side cache.
///
/// The frontend decodes the logo via Canvas2D (faster than
/// shipping a PNG decoder into WASM) and passes raw RGBA bytes
/// here. The image is reused across `render_marks` calls
/// until replaced or cleared.
#[wasm_bindgen]
pub fn set_watermark_image(
    rgba_bytes: &[u8],
    width: u32,
    height: u32,
) -> Result<(), JsValue> {
    let expected = (width as usize)
        .checked_mul(height as usize)
        .and_then(|n| n.checked_mul(4))
        .ok_or_else(|| JsValue::from_str("Overlay dimensions overflow"))?;
    if rgba_bytes.len() != expected {
        return Err(JsValue::from_str(&format!(
            "Overlay RGBA buffer mismatch: got {} bytes, expected {} ({}×{}×4)",
            rgba_bytes.len(),
            expected,
            width,
            height,
        )));
    }
    let img = RgbaImage::from_raw(width, height, rgba_bytes.to_vec())
        .ok_or_else(|| JsValue::from_str("Could not construct RgbaImage for overlay"))?;
    WATERMARK_IMAGE.with(|cell| *cell.borrow_mut() = Some(img));
    Ok(())
}

/// Clear the cached overlay image.
#[wasm_bindgen]
pub fn clear_watermark_image() {
    WATERMARK_IMAGE.with(|cell| *cell.borrow_mut() = None);
}

/// Characters of `text` that no bundled font can draw, without repeats.
/// Empty when the text is safe. Export refuses such text, so the editor
/// uses this to say so while the user is still typing.
#[wasm_bindgen]
pub fn undrawable_characters(text: &str) -> Result<String, JsValue> {
    with_fonts(|fonts| fonts.undrawable(text)).map_err(|e| JsValue::from_str(&e))
}

/// Draw the logo and the visible text for one preview frame and return
/// RGBA bytes ready for `putImageData`.
///
/// `source_rgba` must hold `width × height × 4` bytes, as Canvas2D
/// `getImageData` returns them. `tone_map` is the grid the native loader
/// computed from the original file (see `lumark_engine::tone`); pass an
/// empty slice when there is no original, and automatic ink is chosen
/// from `source_rgba` itself. `image_wm_config_json` may be empty to
/// skip the logo.
#[wasm_bindgen]
pub fn render_marks(
    source_rgba: &[u8],
    width: u32,
    height: u32,
    visible_config_json: &str,
    image_wm_config_json: &str,
    tone_map: &[u8],
) -> Result<Vec<u8>, JsValue> {
    let mut canvas = RgbaImage::from_raw(width, height, source_rgba.to_vec())
        .filter(|_| source_rgba.len() == width as usize * height as usize * 4)
        .ok_or_else(|| {
            JsValue::from_str(&format!(
                "RGBA buffer size mismatch: got {} bytes for {width} × {height}",
                source_rgba.len()
            ))
        })?;
    let visible: VisibleConfig = serde_json::from_str(visible_config_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid visible config JSON: {e}")))?;
    let logo_config: Option<ImageWatermarkConfig> = if image_wm_config_json.is_empty() {
        None
    } else {
        Some(serde_json::from_str(image_wm_config_json).map_err(|e| {
            JsValue::from_str(&format!("Invalid image watermark config JSON: {e}"))
        })?)
    };
    let tone = if tone_map.is_empty() {
        None
    } else {
        Some(ToneMap::from_bytes(tone_map).map_err(|e| JsValue::from_str(&e))?)
    };

    WATERMARK_IMAGE
        .with(|cell| {
            let logo = cell.borrow();
            let logo = logo.as_ref().zip(logo_config.as_ref());
            with_fonts(|fonts| draw_marks(&mut canvas, &visible, logo, fonts, tone.as_ref()))
        })
        .and_then(|drawn| drawn)
        .map_err(|e| JsValue::from_str(&e))?;
    Ok(canvas.into_raw())
}
