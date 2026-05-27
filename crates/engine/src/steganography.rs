//! LSB steganography: embed and extract hidden text in image pixels.
//!
//! Encoding layout (sequential scan, top-left to bottom-right):
//!   [4 bytes magic] [4 bytes length (big-endian u32)] [N bytes UTF-8 payload]
//!
//! Each bit is stored in the LSB of the R, G, or B channel (alpha
//! is skipped). That gives 3 bits per pixel.
//!
//! Limitation: LSB data is destroyed by lossy encoding (JPEG,
//! lossy WebP). When embed is active, output format must be PNG.

use image::RgbaImage;

const MAGIC: [u8; 4] = [0x4C, 0x4D, 0x53, 0x47]; // "LMSG"
const HEADER_BYTES: usize = 8; // 4 magic + 4 length

/// Maximum number of UTF-8 bytes that can be embedded in an image
/// of the given dimensions.
pub fn lsb_capacity(width: u32, height: u32) -> usize {
    let total_bits = (width as usize) * (height as usize) * 3;
    let total_bytes = total_bits / 8;
    total_bytes.saturating_sub(HEADER_BYTES)
}

/// Embed `message` into the LSBs of `image` (in-place).
pub fn lsb_embed(image: &mut RgbaImage, message: &str) -> Result<(), String> {
    let payload = message.as_bytes();
    let cap = lsb_capacity(image.width(), image.height());
    if payload.len() > cap {
        return Err(format!(
            "Message too long: {} bytes, capacity {} bytes",
            payload.len(),
            cap
        ));
    }

    let mut data = Vec::with_capacity(HEADER_BYTES + payload.len());
    data.extend_from_slice(&MAGIC);
    data.extend_from_slice(&(payload.len() as u32).to_be_bytes());
    data.extend_from_slice(payload);

    let mut bit_idx: usize = 0;
    let total_bits = data.len() * 8;

    for pixel in image.pixels_mut() {
        if bit_idx >= total_bits {
            break;
        }
        for channel in 0..3 {
            if bit_idx >= total_bits {
                break;
            }
            let byte_pos = bit_idx / 8;
            let bit_pos = 7 - (bit_idx % 8);
            let bit = (data[byte_pos] >> bit_pos) & 1;
            pixel.0[channel] = (pixel.0[channel] & 0xFE) | bit;
            bit_idx += 1;
        }
    }

    Ok(())
}

/// Extract a hidden message from the LSBs of `image`.
pub fn lsb_extract(image: &RgbaImage) -> Result<String, String> {
    let total_pixel_bits = (image.width() as usize) * (image.height() as usize) * 3;
    if total_pixel_bits / 8 < HEADER_BYTES {
        return Err("Image too small to contain a hidden message".to_string());
    }

    // Single-pass: read header first, then payload, using one flat
    // bit stream over all pixels' R/G/B channels.
    let mut bit_idx: usize = 0;
    let mut header_bytes = [0u8; HEADER_BYTES];
    let header_bits = HEADER_BYTES * 8;

    // Pass 1: extract header (magic + length).
    for pixel in image.pixels() {
        if bit_idx >= header_bits {
            break;
        }
        for channel in 0..3 {
            if bit_idx >= header_bits {
                break;
            }
            let bit = pixel.0[channel] & 1;
            let byte_pos = bit_idx / 8;
            let bit_pos = 7 - (bit_idx % 8);
            header_bytes[byte_pos] |= bit << bit_pos;
            bit_idx += 1;
        }
    }

    if header_bytes[..4] != MAGIC {
        return Err("No hidden message found (magic header mismatch)".to_string());
    }

    let length = u32::from_be_bytes([
        header_bytes[4],
        header_bytes[5],
        header_bytes[6],
        header_bytes[7],
    ]) as usize;

    let cap = lsb_capacity(image.width(), image.height());
    if length > cap {
        return Err(format!(
            "Stored length ({length} bytes) exceeds image capacity ({cap} bytes) — data is corrupt"
        ));
    }

    let total_bits = (HEADER_BYTES + length) * 8;
    if total_pixel_bits < total_bits {
        return Err("Image too small for the declared message length".to_string());
    }

    // Pass 2: read payload bytes, skipping the header pixels.
    let mut payload = vec![0u8; length];
    bit_idx = 0;

    for pixel in image.pixels() {
        for channel in 0..3 {
            if bit_idx >= total_bits {
                break;
            }
            if bit_idx >= header_bits {
                let data_bit_idx = bit_idx - header_bits;
                let byte_pos = data_bit_idx / 8;
                let bit_pos = 7 - (data_bit_idx % 8);
                let bit = pixel.0[channel] & 1;
                payload[byte_pos] |= bit << bit_pos;
            }
            bit_idx += 1;
        }
        if bit_idx >= total_bits {
            break;
        }
    }

    String::from_utf8(payload)
        .map_err(|e| format!("Extracted bytes are not valid UTF-8: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};

    fn test_image(w: u32, h: u32) -> RgbaImage {
        RgbaImage::from_pixel(w, h, Rgba([128, 128, 128, 255]))
    }

    #[test]
    fn capacity_calculation() {
        assert_eq!(lsb_capacity(100, 100), (100 * 100 * 3) / 8 - 8);
        assert_eq!(lsb_capacity(1, 1), 0); // 3 bits = 0 bytes usable after header
    }

    #[test]
    fn embed_extract_ascii_roundtrip() {
        let mut img = test_image(200, 200);
        let msg = "Hello, world! This is a secret watermark.";
        lsb_embed(&mut img, msg).unwrap();
        let extracted = lsb_extract(&img).unwrap();
        assert_eq!(extracted, msg);
    }

    #[test]
    fn embed_extract_unicode_roundtrip() {
        let mut img = test_image(200, 200);
        let msg = "日本語テスト 繁體中文 简体中文 🎨";
        lsb_embed(&mut img, msg).unwrap();
        let extracted = lsb_extract(&img).unwrap();
        assert_eq!(extracted, msg);
    }

    #[test]
    fn extract_no_message() {
        let img = test_image(200, 200);
        let result = lsb_extract(&img);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("magic header mismatch"));
    }

    #[test]
    fn embed_too_long() {
        let mut img = test_image(10, 10);
        let cap = lsb_capacity(10, 10);
        let msg = "x".repeat(cap + 1);
        let result = lsb_embed(&mut img, &msg);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("too long"));
    }

    #[test]
    fn survives_png_roundtrip() {
        let mut img = test_image(200, 200);
        let msg = "PNG roundtrip test — 測試";
        lsb_embed(&mut img, msg).unwrap();

        let dir = std::env::temp_dir().join("lumark-stego-test");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("stego.png");
        img.save(&path).unwrap();

        let reloaded = image::open(&path).unwrap().to_rgba8();
        let extracted = lsb_extract(&reloaded).unwrap();
        assert_eq!(extracted, msg);
    }

    #[test]
    fn destroyed_by_jpg() {
        let mut img = test_image(200, 200);
        let msg = "This will not survive JPEG";
        lsb_embed(&mut img, msg).unwrap();

        let dir = std::env::temp_dir().join("lumark-stego-jpg-test");
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("stego.jpg");
        let rgb = image::DynamicImage::ImageRgba8(img);
        rgb.save(&path).unwrap();

        let reloaded = image::open(&path).unwrap().to_rgba8();
        let result = lsb_extract(&reloaded);
        // JPEG lossy encoding destroys LSB data — extraction should fail
        assert!(result.is_err() || result.unwrap() != msg);
    }
}
