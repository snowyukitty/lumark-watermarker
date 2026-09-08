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
use image::{DynamicImage, RgbaImage};
use lumark_engine::fonts::Fonts;
use lumark_engine::image_overlay::{render_image_overlay_with_dimensions, ImageWatermarkConfig};
use lumark_engine::visible::{compute_watermark_bbox, render};
use lumark_engine::VisibleConfig;
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

thread_local! {
    static FONTS: RefCell<Option<Fonts>> = RefCell::new(None);
    static WATERMARK_IMAGE: RefCell<Option<(RgbaImage, (u32, u32))>> = RefCell::new(None);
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

/// Render the watermark for one preview frame and return RGBA
/// bytes.
///
/// `source_rgba` MUST be a valid `width × height × 4` RGBA8
/// buffer (the frontend gets it via Canvas2D `getImageData`).
/// `config_json` is the serialized `VisibleWatermarkConfig` from
/// the frontend (TypeScript camelCase, matches the Rust
/// `VisibleConfig` deserializer via `#[serde(rename_all =
/// "camelCase")]`).
///
/// Returns the rendered RGBA bytes in the same `width × height`
/// shape, ready to feed into `ImageData` and `putImageData` on a
/// canvas. The browser handles the display from there — no
/// `<img>` tag, no asset protocol, no Tauri IPC, no disk I/O.
#[wasm_bindgen]
pub fn render_watermark(
    source_rgba: &[u8],
    width: u32,
    height: u32,
    config_json: &str,
) -> Result<Vec<u8>, JsValue> {
    let expected_len = (width as usize)
        .checked_mul(height as usize)
        .and_then(|n| n.checked_mul(4))
        .ok_or_else(|| JsValue::from_str("Image dimensions overflow"))?;
    if source_rgba.len() != expected_len {
        return Err(JsValue::from_str(&format!(
            "RGBA buffer size mismatch: got {} bytes, expected {} ({} × {} × 4)",
            source_rgba.len(),
            expected_len,
            width,
            height
        )));
    }

    let config: VisibleConfig = serde_json::from_str(config_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid config JSON: {e}")))?;

    if config.visible_mark_text.trim().is_empty() {
        // No watermark to draw — return the source unchanged.
        // The frontend can skip the canvas redraw on this code
        // path, but returning the bytes keeps the API regular.
        return Ok(source_rgba.to_vec());
    }

    let buf = RgbaImage::from_raw(width, height, source_rgba.to_vec())
        .ok_or_else(|| JsValue::from_str("Could not construct RgbaImage from buffer"))?;
    let source = DynamicImage::ImageRgba8(buf);

    let rendered = with_fonts(|fonts| {
        let font = fonts.font_for(&config.visible_mark_text)?;
        let bold_font = fonts.bold_font_for(&config.visible_mark_text);
        render(&source, &config, font, bold_font)
    })
    .map_err(|e| JsValue::from_str(&e))?
    .map_err(|e| JsValue::from_str(&e))?;

    Ok(rendered.into_raw())
}

/// Install optional Inter Bold bytes into the WASM font cache.
///
/// Native export can discover `Inter-Bold.ttf` from the resources
/// directory at runtime. WASM has no filesystem, so the frontend asks
/// Tauri for the same validated bytes once during bootstrap and calls
/// this function before `init_fonts()`. If the user has not provided a
/// drop-in, the frontend simply skips this call and both preview/export
/// use synthetic bold.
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
/// app startup so the first real `render_watermark` doesn't pay
/// the (~10 ms) font-parse cost.
#[wasm_bindgen]
pub fn init_fonts() -> Result<(), JsValue> {
    with_fonts(|_| ()).map_err(|e| JsValue::from_str(&e))
}

/// Compute the watermark bounding box without rendering pixels.
/// Returns a JSON string `{"x":…,"y":…,"w":…,"h":…}` or `null`
/// for tile mode / empty text.
#[wasm_bindgen]
pub fn compute_bbox(image_w: u32, image_h: u32, config_json: &str) -> Result<JsValue, JsValue> {
    let config: VisibleConfig = serde_json::from_str(config_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid config JSON: {e}")))?;

    let bbox = with_fonts(|fonts| {
        let font = fonts.font_for(&config.visible_mark_text).ok()?;
        let bold_font = fonts.bold_font_for(&config.visible_mark_text);
        compute_watermark_bbox(image_w, image_h, &config, font, bold_font)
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
/// here. The image is reused across `render_watermark_v2` calls
/// until replaced or cleared.
#[wasm_bindgen]
pub fn set_watermark_image(rgba_bytes: &[u8], width: u32, height: u32) -> Result<(), JsValue> {
    set_watermark_image_with_dimensions(rgba_bytes, width, height, width, height)
}

#[wasm_bindgen]
pub fn set_watermark_image_with_dimensions(
    rgba_bytes: &[u8],
    width: u32,
    height: u32,
    original_width: u32,
    original_height: u32,
) -> Result<(), JsValue> {
    if original_width == 0 || original_height == 0 {
        return Err(JsValue::from_str("Overlay dimensions must be positive"));
    }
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
    WATERMARK_IMAGE
        .with(|cell| *cell.borrow_mut() = Some((img, (original_width, original_height))));
    Ok(())
}

/// Clear the cached overlay image.
#[wasm_bindgen]
pub fn clear_watermark_image() {
    WATERMARK_IMAGE.with(|cell| *cell.borrow_mut() = None);
}

/// Render visible text watermark AND optional image overlay in
/// one pass. Returns RGBA bytes ready for `putImageData`.
///
/// `image_wm_config_json` can be an empty string to skip the
/// image overlay (backward compatible with callers that only
/// have text).
#[wasm_bindgen]
pub fn render_watermark_v2(
    source_rgba: &[u8],
    width: u32,
    height: u32,
    visible_config_json: &str,
    image_wm_config_json: &str,
) -> Result<Vec<u8>, JsValue> {
    let expected_len = (width as usize)
        .checked_mul(height as usize)
        .and_then(|n| n.checked_mul(4))
        .ok_or_else(|| JsValue::from_str("Image dimensions overflow"))?;
    if source_rgba.len() != expected_len {
        return Err(JsValue::from_str(&format!(
            "RGBA buffer size mismatch: got {} bytes, expected {} ({} × {} × 4)",
            source_rgba.len(),
            expected_len,
            width,
            height
        )));
    }

    let visible_config: VisibleConfig = serde_json::from_str(visible_config_json)
        .map_err(|e| JsValue::from_str(&format!("Invalid visible config JSON: {e}")))?;

    let image_wm_config: Option<ImageWatermarkConfig> =
        if image_wm_config_json.is_empty() {
            None
        } else {
            Some(serde_json::from_str(image_wm_config_json).map_err(|e| {
                JsValue::from_str(&format!("Invalid image watermark config JSON: {e}"))
            })?)
        };

    let buf = RgbaImage::from_raw(width, height, source_rgba.to_vec())
        .ok_or_else(|| JsValue::from_str("Could not construct RgbaImage from buffer"))?;
    let source = DynamicImage::ImageRgba8(buf);
    let mut canvas = source.to_rgba8();

    // Step 1: image overlay (logo/signature) — composited first so
    // text sits on top for readability.
    if let Some(ref iw_cfg) = image_wm_config {
        if iw_cfg.enabled {
            WATERMARK_IMAGE.with(|cell| {
                let slot = cell.borrow();
                let (overlay, dimensions) = slot
                    .as_ref()
                    .ok_or_else(|| JsValue::from_str("Logo is not ready"))?;
                render_image_overlay_with_dimensions(&mut canvas, overlay, *dimensions, iw_cfg)
                    .map_err(|e| JsValue::from_str(&e))
            })?;
        }
    }

    // Step 2: text watermark.
    let has_text = !visible_config.visible_mark_text.trim().is_empty();
    if has_text {
        let text_source = DynamicImage::ImageRgba8(canvas);
        let rendered = with_fonts(|fonts| {
            let font = fonts.font_for(&visible_config.visible_mark_text)?;
            let bold_font = fonts.bold_font_for(&visible_config.visible_mark_text);
            render(&text_source, &visible_config, font, bold_font)
        })
        .map_err(|e| JsValue::from_str(&e))?
        .map_err(|e| JsValue::from_str(&e))?;
        return Ok(rendered.into_raw());
    }

    Ok(canvas.into_raw())
}
