# AGENTS.md: Lumark

Lumark (Luma + Mark) is a local-first, privacy-first image watermark tool for the
desktop, Windows first. Tauri v2, React, TypeScript, Tailwind CSS v4, Zustand and a Rust
engine. This repository is public: commits, docs and comments are English.

## Promises to the user

Changing any of these needs the owner's approval.

- No cloud upload, no login, no telemetry, ever.
- No fake success. A disabled feature looks disabled and says why. If a needed CJK font is
  missing, return a clear error, never tofu boxes.
- Export never overwrites the source image.
- `visibleMarkText` and `hiddenMarkText` stay separate. Never derive one from the other.
- Every visible string exists in all four locales: `en`, `ja`, `zh-TW`, `zh-CN`.
- The hidden mark uses LSB and exports as PNG, because JPEG destroys it. WebP is
  lossless only. EXIF preservation is off in v0.1.

The visual direction is accepted for v0.1. Refine it in small passes. A broad redesign
needs the owner's visual sign-off before it merges.

## One renderer

The live preview and the export call the same `engine::visible::render` with the same
`VisibleConfig`, so what you see is what you get.

- Preview: the engine compiled to WASM, called in `PreviewCanvas.tsx` through Canvas 2D, at
  most 1000 px on the short edge.
- Export: the same engine compiled natively, called from the Tauri commands at full size.

**Do not reintroduce a CSS overlay watermark.** It took nine architectures to get here.
Read `docs/wysiwyg-contract.md` before you touch `PreviewCanvas.tsx` or `crates/engine/`.

## Map

| Path | Holds |
|---|---|
| `crates/engine` | Pure image processing, native and WASM. The only place watermarks are drawn |
| `crates/engine-wasm` | Thin wasm-bindgen wrapper; its output in `src/wasm-engine/` is committed |
| `crates/cli` | Batch watermarking from a terminal, on the same engine |
| `src-tauri/src/commands/` | File I/O, batch export, caches, and the bridge to the UI |
| `src/lib/store.ts` | The single Zustand store: settings persist, images and export runs do not |
| `src/lib/tauri.ts` | Every `invoke()` call |
| `src/lib/wasmEngine.ts` | Loads the WASM module once |
| `src/lib/i18n.ts` | The four dictionaries |

## Rules the code must keep

- Font sizes and margins are given at `REFERENCE_EDGE = 1000` on the short edge and scaled
  with `scale_to_image()`. No absolute pixel values.
- `WatermarkPosition` is a 9-grid anchor in kebab-case or `Custom { x, y }` from 0 to 1. Its
  Rust and TypeScript shapes must match (`src/lib/types.ts`). A new config field takes
  `#[serde(default)]`, so saved settings still load.
- Tauri commands take an `imagePath`, never an ID. Store paths and metadata, not
  full-resolution image data.
- The webview loads files only through the asset protocol, scoped to `$APPCACHE/**`,
  `$APPDATA/**` and `$APPLOCALDATA/**`. Never pass an arbitrary user path to
  `convertFileSrc`.
- `export.rs` uses `std::fs` and stays out of the WASM build. It creates files and never
  replaces one.
- Marks draw from fonts embedded in the engine: Inter Variable at weight 600, Noto Sans TC, and
  two supplements with the Japanese and Simplified Chinese characters that Noto Sans TC lacks
  (`scripts/build-cjk-supplement.py`). Inter Bold is an optional file the user can add.
- `ink: "auto"` picks light or dark per picture from a `ToneMap`. Native code computes the map
  from the original file and the preview receives it, so both make the same choice. Do not
  compute it again in the webview.
- Settings saved before a field existed must keep their look: `ink` defaults to `fixed` when it
  is missing, while new installs start with `auto`.
- The dev port, 19993, is set in both `vite.config.ts` and `src-tauri/tauri.conf.json`. Keep
  them equal.

## Commands

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev               # the full app
pnpm dev                     # frontend only
pnpm wasm:build              # after any change in crates/engine or crates/engine-wasm
pnpm build:exe               # Windows installer; prints its path and SHA-256
```

The first WASM build needs `rustup target add wasm32-unknown-unknown` and
`cargo install wasm-pack`.

Before merging:

```powershell
pnpm wasm:build              # commit the result if the engine changed
pnpm check:parity            # preview and export draw identical bytes
pnpm test                    # frontend
pnpm build
cargo test --workspace
pnpm check:ui-overflow
pnpm qa:image
```

After a change to the engine, the preview or the asset protocol, also do the manual pass in
`docs/manual-qa-image-preview.md`. Pushing a `v*` tag builds a release: that is the owner's
decision.

## When you are doing this, read that

| Task | Read |
|---|---|
| Engine or preview | `docs/wysiwyg-contract.md`, `docs/watermark-engine-references.md` |
| UI flows | `docs/usage-guide.md`, `docs/ui-redesign-history.md` |
| Choosing what to build next | `docs/ux-review-and-roadmap.md` |
| A large refactor | `docs/session-2026-05-19-retrospective.md`, for the dead ends already tried |
| A release | `docs/release-smoke-checklist.md` |
| Why something is the way it is | `docs/milestones.md`, `docs/handoff-to-codex.md` |
