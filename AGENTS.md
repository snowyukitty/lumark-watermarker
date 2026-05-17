# Lumark Agent Notes

## Scope

Lumark v0.1 is a local-first desktop watermark tool built with Tauri v2,
React, TypeScript, Tailwind CSS v4, Rust, and pnpm.

**Current status:** v0.1 **preview-alpha** freeze. Milestone A
(scaffold) and Milestone B (real visible-watermark export, including
the B.2 image-preview pipeline fix) are shipped. Milestone C (invisible
watermark embed/extract) is **not started** and must not be started
without explicit approval.

See `docs/v0.1-preview-alpha-freeze.md` for the canonical state-of-
project snapshot, and `docs/wake-up-prompt.md` for the prompt to paste
when resuming work in a fresh session.

## Product Rules

- Local-first and privacy-first.
- No cloud upload.
- No login.
- No fake success states.
- Store image paths and metadata, not full-resolution base64.
- Keep `visibleMarkText` and `hiddenMarkText` separate.
- Tauri commands should accept `imagePath` values unless a backend
  session store is deliberately added.
- Invisible watermarking is Beta/Experimental — configuration-only
  until Milestone C.
- EXIF preservation is Coming Soon and disabled for v0.1.
- WebP is lossless-only for the Rust `image` crate path; keep its
  quality slider disabled.
- The webview only loads files via the Tauri asset protocol scoped to
  `$APPCACHE/**` etc. Never feed an arbitrary user path into
  `convertFileSrc`.

## Milestone Boundaries

### Milestone A — Shipped

- GUI shell, state, presets, tokens, preview overlay, file loading.
- Stubbed processing boundaries (no real backend export yet).

### Milestone B — Shipped (commit `32f2a88`)

- Real visible-text watermark export in Rust (`imageproc` + `ab_glyph`,
  not `rusttype`).
- PNG / JPG / WebP (lossless) export.
- 9-grid position math, multi-line text, hex colour, opacity 0–100.
- Batch processing with per-image progress and per-image result.
- Honest filename rules (no overwrite of source).
- Rotation in export is intentionally **preview-only** in v0.1 — the
  CSS overlay rotates, the Rust renderer draws upright. Documented in
  the source and the README.
- Inter is embedded at compile time. Noto Sans TC is optional at
  runtime (drop into `src-tauri/resources/fonts/`); CJK-needed text
  without the font returns a clear error instead of tofu.

### Milestone B.2 — Shipped (commit `4c44c9f`)

- Local image preview pipeline: Rust generates thumbnail (≤320 px) and
  preview (≤2000 px) JPGs in `$APPCACHE` keyed by path + size + mtime.
- Tauri asset protocol enabled with scope limited to
  `$APPCACHE/** / $APPDATA/** / $APPLOCALDATA/**`. The original full
  source path is never exposed to the webview.
- Frontend `Workspace` and `PreviewCanvas` use the cached paths plus a
  graceful "Preview unavailable" fallback on load error.
- 7 new Rust tests for cache-key + resize. Total 35 / 35 passing.
- Manual QA checklist at `docs/manual-qa-image-preview.md`.

### Milestone C — Not started

- PNG-only invisible watermark LSB prototype (embed + extract, CRC,
  capacity check, round-trip tests).
- Real embed of `hiddenMarkText` (currently configuration-only, stays
  separate from `visibleMarkText`).

## Development Commands

- Install: `pnpm install --frozen-lockfile`
- Frontend build: `pnpm build`
- Rust check: `cargo check` from `src-tauri`
- Rust tests: `cargo test` from `src-tauri`
- Headless layout overflow check: `pnpm check:ui-overflow`
- Desktop dev: `pnpm tauri dev`

## Current Verification

As of 2026-05-18 (v0.1 preview-alpha freeze):

- `pnpm install --frozen-lockfile` passes.
- `pnpm build` passes.
- `cargo check` in `src-tauri` passes.
- `cargo test` in `src-tauri` passes — 35 / 35.
- `pnpm check:ui-overflow` clean at 1280×800 and 1440×900.
- Manual image-preview QA: not automated; see
  `docs/manual-qa-image-preview.md`. Run after any change to image
  loading, preview rendering, or the asset protocol config.

## UI Ownership / Visual Design

- The current Claude Studio v3 visual direction is **committed and
  accepted** for v0.1 (see `docs/ui-redesign-history.md`).
- Future UI work should be small refinement passes, not another broad
  redesign. See `docs/ux-review-and-roadmap.md` for the prioritized
  list (compact thumbnail strip, real preset preview thumbnails,
  Presets-page documentation pass — all P0 for the next sprint).
- Do not merge a fresh UI redesign branch without explicit visual
  sign-off.

## What to read first when resuming

1. `docs/v0.1-preview-alpha-freeze.md` — single-page state-of-project.
2. `docs/wake-up-prompt.md` — paste-ready prompt for a fresh session.
3. `docs/handoff-to-codex.md` — engineering handoff log.
4. `docs/ux-review-and-roadmap.md` — what to build next and why.
