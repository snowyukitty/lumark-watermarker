# Milestone history

Moved from `AGENTS.md` with the wording kept. These are dated records of what
shipped and why, not current instructions. B.8 is the current preview architecture.

### Milestone A — Shipped (initial)

- GUI shell, state, presets, tokens, preview overlay, file loading.
- Stubbed processing boundaries (no real backend export).

### Milestone B — Shipped (`32f2a88`)

- Real visible-text watermark export (`imageproc` + `ab_glyph`).
- PNG / JPG / WebP-lossless.
- 9-grid position, multi-line text, hex colour, opacity 0–100.
- Batch processing with per-image progress and per-image result.
- Honest filename rules; no source overwrite.

### Milestone B.2 — Image preview pipeline (`4c44c9f`)

- Cached thumbnail (≤320 px) + preview (≤2000 px) JPGs in
  `$APPCACHE/com.lumark.desktop/{thumbnails,previews}/`, keyed by
  `path + size + mtime`.
- Tauri asset protocol enabled with narrow scope.
- Frontend uses cached paths, with graceful "Preview unavailable"
  fallback.

### Milestone B.3a–e — Export visual fidelity + diagnostics

| Commit | What |
|---|---|
| `5f8b730` (B.3a) | Size parity via REFERENCE_EDGE = 1000 scaling on both sides (ImageMagick / Lightroom / Pillow pattern). Compact thumbnail strip. |
| `a699f4d` (B.3b) | Real rotation export via `rotate_about_center` + buffer composite; Reveal-in-OS Tauri command; wider strip; honest fixes following an iteration that silently lost edits. |
| `c936e2b` (B.3c) | Found the underlying weight mismatch: `ab_glyph` cannot set the wght axis on a variable font. Implemented synthetic bold via 2-pass +1-px offset on a clean-alpha buffer that preserves the user's exact opacity. |
| `5496dc9` (B.3d) | Loud `[lumark]` logging; pre-flight `output_dir` check; frontend empty-result guard; engine descender padding; end-to-end pipeline tests. |
| `1321383` (B.3e) | Panic catch around the whole batch; stdout+stderr flush; all-format roundtrip test. |

### Milestone B.4 — Persistence + optional bold (`8d74452`)

- Zustand `persist` middleware on settings, exportConfig,
  visibleConfig, invisibleConfig, tokenValues, recentImagePaths.
- Recent files chips on the empty workbench (up to 4 + Reopen recent
  N).
- Reset preferences button on Settings.
- Optional `Inter-Bold.ttf` runtime drop-in for pixel-accurate Latin
  weight. Native export loads it directly; the WASM preview receives
  the same validated bytes once at startup. Synthetic bold remains the
  fallback when absent.

### Milestone B.5 — Presets documentation pass

- "How presets work" 3-step ordered list, token explainer above the
  token-values grid, and a one-line description under each preset
  category (`PresetList.tsx`).
- Apply now auto-navigates to the Workspace so the user sees the
  watermark land on their image rather than guessing whether it
  worked.
- All copy translated across en / ja / zh-TW / zh-CN.
- Roadmap doc refreshed: A1 marked shipped, A5 marked obsolete
  (B.3b made rotation real on export).

### Milestone B.7 — WYSIWYG architectural fix

- The editor's live preview no longer uses a CSS overlay. New
  Tauri command `render_live_preview` in
  `src-tauri/src/commands/live_preview.rs` runs the source
  image's cached preview JPG through the same
  `engine::visible::render` the export pipeline uses, then writes
  the result to `$APPCACHE/com.lumark.desktop/live-previews/<hash>.jpg`.
  `PreviewCanvas.tsx` displays it via `<img>` + `convertFileSrc`,
  debounced 300 ms after each `visibleConfig` change. The previous
  render stays visible during the next render — no flash.
- There is no longer any CSS-vs-Rust contract to maintain for the
  editor preview because there's only one render path. The same
  engine is also used for preset chip previews (B.6) and for the
  final export. One source of truth.
- `docs/wysiwyg-contract.md` rewritten to reflect the new
  architecture; the historical mismatch table is preserved for
  context.

### Milestone B.7.1 — Hybrid (shipped, then superseded)

Hybrid CSS overlay + Rust render. The visual swap from one
rasterizer to the other was perceptible, and the Rust path was
still slow. Replaced by B.7.2.

### Milestone B.8 — WASM engine in webview

- Workspace restructure: `crates/engine` is a standalone Rust
  library used by BOTH the native Tauri commands (export) AND
  the in-webview live preview (compiled to WASM via
  `crates/engine-wasm`).
- `pnpm wasm:build` produces `src/wasm-engine/` (loaded by
  Vite). One-time setup: `rustup target add wasm32-unknown-unknown`
  then `cargo install wasm-pack`.
- `PreviewCanvas.tsx` is now a Canvas2D-based component:
  decodes source JPG to RGBA once, then calls WASM
  `render_watermark` on every config change. Synchronous,
  in-process, no IPC, no debounce.
- The `live_preview` Rust command from B.7 is preserved but
  unused by the editor (kept registered in `lib.rs` for any
  future tooling that needs server-side preview generation).
- WYSIWYG promise: pixel-for-pixel match with the export
  (modulo preview being rendered at ≤ 1000 px short edge for
  speed; the watermark itself scales identically due to
  `REFERENCE_EDGE = 1000`).
- See `docs/wysiwyg-contract.md` for the architecture rewrite.

### Milestone B.7.2 — Single-renderer fast preview (superseded)

- Removes the CSS overlay entirely. One renderer = no visible
  swap, no jank. Every preview pixel is engine output.
- Optimizes the Rust pipeline so the editor feels responsive
  without a CSS overlay crutch:
  - **Decoded source cache**: in-memory `LivePreviewState`
    (Tauri managed state) holds decoded RGBA source images
    keyed by `(path, mtime, target_short_edge)`. Eliminates
    30-50 ms JPG decode per render after the first.
  - **Render at display resolution**: the frontend sends
    `displayShortEdge` from `ResizeObserver`. The engine renders
    at min(MAX_RENDER_EDGE=1200, max(MIN_RENDER_EDGE=400,
    requested)) instead of full source resolution. 4-6× faster.
    Visual result is identical because the engine scales the
    watermark by `min(w,h) / REFERENCE_EDGE = 1000`.
  - **Disk-cached output**: same as before — identical config
    returns instantly.
- Debounce dropped from B.7.1's 300 ms to 50 ms — only enough
  to batch genuine keystroke / slider bursts. Typical
  user-perceived latency: ~110-150 ms from keystroke to swap.
- Browser `<img>` src swap is atomic (old frame held until new
  loads), so the change has no flash.
- `LivePreviewState` registered via
  `tauri::Builder::default().manage(LivePreviewState::default())`
  in `lib.rs`.
- `docs/wysiwyg-contract.md` reflects single-renderer
  architecture again (was rewritten for hybrid in B.7.1).

### Milestone B.9 — UX polish pass

Seven small refinements landed in one go, no architecture changes:

- **Collapsible thumbnail strip.** Chevron toggle in the Workspace
  header collapses the left rail to ~52 px (showing only thumbnails);
  state persisted via Zustand `persist`.
- **Free drag-to-position.** Pointer-capture on the canvas updates a
  new `WatermarkPosition::Custom { x, y }` engine variant (fractional
  coordinates of the image). Margin is ignored for Custom anchors;
  clicking any 9-grid cell snaps back to that anchor. No snap, no
  hit-test — pointer position becomes the watermark centre. Works in
  preview AND export because the engine is the single render path.
- **Text stroke / outline.** Independent `strokeWidth` (0–8 at
  REFERENCE_EDGE=1000), `strokeColor`, `strokeOpacity` fields on
  `VisibleConfig`. Stroke is rendered into its own layer (square
  outline, multi-offset draw) then composited under the fill so the
  user's chosen fill opacity stays exact. Backwards-compat: new
  fields use `#[serde(default)]` so pre-B.9 persisted configs
  deserialize cleanly.
- **Curated palette swatches** (6 watermark neutrals + 10 Tailwind
  500 accents = 16) inline under both fill and stroke colour
  pickers.
- **Inline output-folder picker** on the action bar when the only
  thing blocking export is a missing folder — no detour through
  Output page.
- **Default theme = dark.** First-launch only; existing persisted
  prefs untouched.
- **Author / publisher metadata** = `snowy_smile` (tauri.conf.json
  publisher + copyright, src-tauri Cargo authors, package.json
  author, Settings footer).

Build automation added alongside:

- `pnpm build:exe` — local one-shot (wasm:build + tauri NSIS).
- `.github/workflows/windows-snapshot.yml` — per-push Windows
  installer artifact uploaded to GitHub Actions, 14-day retention,
  skippable via `[skip-build]` in commit message.

i18n: every new string translated across en / ja / zh-TW / zh-CN.
Validation: 83 / 83 workspace tests (was 75; +8 covering stroke
footprint, stroke colour, Custom anchor centring + off-canvas,
backwards-compat deserialization).

### Milestone B.6 — Real preset preview thumbnails + bundled CJK

- New `render_preset_preview` Tauri command (`commands/preset_previews.rs`)
  renders each preset onto a deterministic 1000×667 warm-to-cool
  gradient sample via the existing `engine::visible::render`. Cached
  under `$APPCACHE/com.lumark.desktop/preset-previews/<hash>.jpg`. Hash
  mixes the preset id, substituted text, every config field, and a
  `SAMPLE_VERSION` constant. Cache hits are O(1).
- `PresetList.tsx` shows an 88×48 preview chip on each row; loading
  state is a soft pulse, error state shows "Preview unavailable".
  Re-renders on debounced token changes.
- **Noto Sans TC is now bundled** at
  `src-tauri/resources/fonts/NotoSansTC-Regular.otf` (SIL OFL v1.1,
  TC subset, ≈ 5.7 MB) so all 7 built-in CJK presets show real
  previews out of the box. `tauri.conf.json` `bundle.resources`
  ships the font + `OFL.txt` with packaged builds.
- A3 in `docs/ux-review-and-roadmap.md` marked shipped.

### Milestone C — Shipped (LSB steganography)

- `crates/engine/src/steganography.rs`: `lsb_embed`, `lsb_extract`,
  `lsb_capacity`. Magic header `LMSG`, sequential R/G/B LSB scan,
  3 bits/pixel. 7 unit tests (including PNG roundtrip survival and
  JPEG destruction documentation).
- Batch pipeline embeds when `invisibleConfig.enabled && mode ===
  "embed"` with non-empty text. Output format forced to PNG.
- `extract_hidden_mark` Tauri command for extraction.
- Frontend panel: embed mode (text + capacity + PNG-only notice),
  extract mode (file picker + result display).
- All "Milestone C" / "Beta" strings replaced with real LSB
  descriptions across all 4 locales.

### First-minute milestone — marks that read, and a first run that shows them

- First screen: type the mark and see it on a bright, a dark and a busy
  sample before any file is open.
- Looks: five one-click styles, shown on the user's own picture.
- Automatic light or dark ink per picture (`ToneMap`), Inter at weight
  600, outlines from a distance field, evenly spaced brick pattern.
- Japanese and Simplified Chinese characters that used to come out as
  empty boxes now have glyphs. Undrawable characters block the export
  and are named.
- Photos follow their EXIF orientation and keep their ICC profile
  (PNG, JPG, WebP).
- Keyboard: arrow keys in the image strip, looks, position grid and
  preview canvas.
- New checks: `pnpm check:parity` and `pnpm test`.

## Verification baseline (as of 2026-05-20, after B.9 polish)

- `pnpm install --frozen-lockfile` passes.
- `pnpm wasm:build` passes.
- `pnpm build` passes.
- `cargo test --workspace` passes — **90 / 90**.
- `pnpm qa:image` passes.
- `pnpm check:ui-overflow` clean at 1280×800 and 1440×900.
- `pnpm tauri build --bundles nsis` passes (15.3 MiB NSIS installer).
- Manual image-preview + export QA: see
  `docs/manual-qa-image-preview.md`. **Required** after any change to
  the engine, the preview overlay, or the asset protocol.
