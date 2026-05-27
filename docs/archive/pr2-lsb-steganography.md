# PR2: LSB Steganography (Hidden Watermark)

Status: planned — deferred from the image-watermark PR.

## Summary

Embed invisible text data in image pixels using LSB (Least
Significant Bit) steganography. Users can embed a hidden message
during export and extract it from a watermarked PNG. Start with a
simple sequential LSB scheme; DCT-based robustness can be added
later.

## Encoding Scheme

- Magic header: 4 bytes `[0x4C, 0x4D, 0x53, 0x47]` ("LMSG")
- Length: 4 bytes big-endian u32 (UTF-8 byte length)
- Payload: UTF-8 bytes of the message
- 1 LSB per R/G/B channel (skip alpha), 3 bits per pixel,
  sequential scan from top-left

**Capacity:** `(width × height × 3) / 8 − 8` bytes.

**Limitation:** LSB data is destroyed by lossy encoding (JPEG,
lossy WebP). When embed is enabled, output format must be forced
to PNG.

## Implementation Plan

### 1. New Rust module: `crates/engine/src/steganography.rs`

```rust
pub fn lsb_embed(image: &mut RgbaImage, message: &str) -> Result<(), String>
pub fn lsb_extract(image: &RgbaImage) -> Result<String, String>
pub fn lsb_capacity(width: u32, height: u32) -> usize
```

Available on both native and WASM (no `cfg` gate).

### 2. Rust-side config

```rust
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InvisibleWatermarkConfig {
    pub enabled: bool,
    pub mode: InvisibleMode, // "embed" | "extract"
    pub hidden_mark_text: String,
}
```

### 3. Batch pipeline integration

Pipeline: source → image overlay → text render → **lsb_embed** → encode

If invisible embed is enabled, force output format to PNG.

### 4. New Tauri command: `extract_hidden_mark`

`src-tauri/src/commands/extract.rs`:
```rust
#[tauri::command]
pub fn extract_hidden_mark(image_path: String) -> Result<String, String>
```

### 5. Frontend changes

- Update `processBatch` IPC to pass `invisibleConfig`
- Add `extractHiddenMark()` Tauri IPC wrapper
- Add transient `extractedText` / `extractionError` to store
- Update `InvisibleWatermarkPanel.tsx`:
  - Remove "not implemented" notice
  - Add extract UI (file picker → extract button → result textarea)
  - Add PNG-only notice
  - Add capacity indicator
- Show format-override notice in Output panel when hidden mark
  is enabled and format is not PNG

### 6. i18n keys

Update `hidden.metaBeta` → `hidden.metaPngOnly`, add
`hidden.pngNotice`, `hidden.extractButton`, `hidden.extractChoose`,
`hidden.extractResult`, `hidden.extractEmpty`, `hidden.capacity`

### 7. Tests

- `lsb_embed_extract_roundtrip` (ASCII + Unicode)
- `lsb_extract_no_message` → clean error
- `lsb_capacity_calculation`
- `lsb_embed_too_long` → error
- `lsb_survives_png_roundtrip` → embed, encode PNG, decode, extract
- `lsb_destroyed_by_jpg` → documents the limitation

### 8. Future: DCT robustness

After LSB ships, consider DCT/DWT frequency-domain embedding for
JPEG-survivable hidden marks. This is significantly more complex
but useful for leak-tracing use cases.
