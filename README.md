# Lumark

Lumark = Luma + Mark.

Lumark is a local-first, privacy-first desktop watermark tool for
Windows first and macOS later. It is built with Tauri v2, React,
TypeScript, Tailwind CSS v4, Rust, and pnpm.

## Current Status

**v0.1 — preview-alpha (freeze: 2026-05-18).**

Shipped:

- The full desktop app shell, the Claude Studio v3 UI, and the
  in-app language toggle (English / 日本語 / 繁體中文 / 简体中文).
- **Real visible watermark export** (PNG, JPG with quality slider,
  WebP lossless) — Milestone B.
- Cached local image preview pipeline backed by the Tauri asset
  protocol — Milestone B.2.

Not shipped:

- Invisible watermark embed/extract — Milestone C, not started.
- EXIF preservation — disabled in v0.1.
- Export rotation — preview-only; the Rust renderer draws upright.
- Release installers / package flow.

See `docs/v0.1-preview-alpha-freeze.md` for the canonical
state-of-project snapshot and `docs/wake-up-prompt.md` for the prompt
to paste when resuming work later.

## Run Locally

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

The dev server binds to `http://127.0.0.1:1993`.

### Windows dev-server note

If you previously saw `Error: listen EACCES: permission denied ::1:1420`,
that is Windows reserving ports for Hyper-V / WSL. Lumark binds the Vite
dev server to IPv4 `127.0.0.1:1993` to avoid the IPv6 / port-reservation
issue. The reserved ranges can be inspected with
`netsh interface ipv4 show excludedportrange protocol=tcp`.

## Validate

```powershell
pnpm build
cd src-tauri ; cargo check ; cargo test
cd ..
pnpm check:ui-overflow
```

For the loaded-editor state (which the headless overflow checker cannot
exercise), follow `docs/manual-qa-image-preview.md` in a real
`pnpm tauri dev` window.

## What Works

- Tauri desktop app shell.
- Local image loading and metadata retrieval.
- Image state stores file paths and metadata — no full-resolution base64
  in Zustand.
- Cached preview pipeline:
  - Rust generates a thumbnail (≤320 px) and a preview (≤2000 px) JPG
    in `$APPCACHE/com.lumark.app/{thumbnails,previews}/` for every
    loaded image, keyed by `path + size + mtime` so editing the source
    on disk invalidates the cache automatically.
  - The webview only loads those cache files through the Tauri asset
    protocol — scope is limited to `$APPCACHE/**` (plus `$APPDATA` and
    `$APPLOCALDATA`). Arbitrary user paths are never exposed to the
    webview.
  - Failed previews fall back to a polished "Preview unavailable" card;
    failed thumbnails fall back to a placeholder icon. No raw
    broken-image icon ever reaches the user.
- Visible watermark CSS preview overlay (rotates) plus real Rust export
  (upright; preview-only rotation is documented honestly).
- Built-in presets and a token replacement system
  (`{purpose}`, `{platform}`, `{name}`, `{handle}`, `{date}`).
- `visibleMarkText` and `hiddenMarkText` are stored independently.
- Invisible watermark UI is Beta / Experimental and configuration-only.
- **Milestone B — visible watermark export.**
  - Rust engine: `imageproc` + `ab_glyph` (not `rusttype`).
  - PNG export — lossless.
  - JPG export — quality slider 1–100.
  - WebP export — lossless-only via the `image` crate (matches UI).
  - 9-grid position layout (top / center / bottom × left / center /
    right) with configurable margin.
  - Multi-line text with per-line horizontal alignment matching the
    selected anchor.
  - Batch processing with per-image progress and per-image
    success/error reporting.
  - Honest filename rules:
    `{original}_lumark`, `{original}_{date}`, `{prefix}_{original}`,
    `{original}_{suffix}`. Never overwrites the source file.
  - Inter (Latin) is embedded at compile time from `public/fonts/`.
    CJK rendering works once `NotoSansTC-Regular.otf` is placed in
    `src-tauri/resources/fonts/` (see that folder's README for the
    download link). Exporting CJK text without the font returns a
    clear error instead of producing tofu boxes.

## What Does Not Work Yet

- **Invisible watermark embed/extract.** Milestone C, not started.
  The configuration UI is honest about this; the helpers in
  `src/lib/tauri.ts` throw a clear "Milestone C" error if called.
- **EXIF preservation.** Field accepted from the frontend, always
  treated as `false`.
- **Export rotation.** The CSS preview rotates, but the Rust export
  renders text upright. Documented honestly in the source, in this
  README, and in `docs/handoff-to-codex.md`.
- **Release installers / package flow.**

## UX Roadmap

See `docs/ux-review-and-roadmap.md` for the prioritized list of next
sprints. The top three (all P0) are:

1. Compact thumbnail strip with object-contain fit.
2. Presets-page documentation pass with category + token explainers.
3. Real preset preview thumbnails (render each preset onto a sample
   image once, cache in `$APPCACHE/preset-previews/`).

## Handoff Notes

Before starting any work, read in this order:

1. `AGENTS.md` — scope, rules, milestone status, dev commands.
2. `docs/v0.1-preview-alpha-freeze.md` — single-page state-of-project.
3. `docs/handoff-to-codex.md` — engineering handoff log.
4. `docs/ux-review-and-roadmap.md` — what to build next and why.

`docs/wake-up-prompt.md` is a paste-ready brief for opening a fresh
Claude Code or Codex session against this repo.
