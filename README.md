# Lumark

Lumark = Luma + Mark.

Lumark is a local-first, privacy-first desktop watermark tool for Windows first and macOS later. It is built with Tauri v2, React, TypeScript, Tailwind CSS v4, Rust, and pnpm.

## Current Status

Lumark v0.1 has Milestone A functionality plus the Claude Studio UI
redesign (light-first, ink-led, hairline-divided). The UI is now in
production-quality state and ready for visual sign-off.

Real image export, real invisible watermark processing, EXIF preservation,
and release installers are not implemented yet.

UI also supports an in-app language toggle: **English / 日本語 / 繁體中文 /
简体中文**. The initial language is auto-detected from the OS, and can be
changed under Settings → Language. Dark theme is supported and high-contrast.

## Run Locally

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

The dev server binds to `http://127.0.0.1:1993`.

### Windows dev-server note

If you previously saw `Error: listen EACCES: permission denied ::1:1420`, that is
Windows reserving ports for Hyper-V / WSL. Lumark binds the Vite dev server to
IPv4 `127.0.0.1:1993` to avoid the IPv6 / port-reservation issue. The reserved
ranges can be inspected with `netsh interface ipv4 show excludedportrange protocol=tcp`.

## Validate

```powershell
pnpm build
cd src-tauri
cargo check
```

## What Works Now

- Tauri desktop app shell.
- Local image loading and metadata retrieval.
- Image state stores file paths and metadata, not full-resolution base64.
- Preview canvas displays selected local images with `convertFileSrc`.
- Visible watermark CSS preview overlay.
- Built-in presets and token replacement.
- Separate `visibleMarkText` and `hiddenMarkText` fields.
- Invisible watermark configuration UI marked Beta / Experimental.
- **Milestone B**: real visible watermark export.
  - Rust engine: `imageproc` + `ab_glyph` (not `rusttype`).
  - PNG export — lossless.
  - JPG export — quality slider 1–100.
  - WebP export — lossless-only via the `image` crate (matches UI).
  - 9-grid position layout (top/center/bottom × left/center/right) with
    configurable margin.
  - Multi-line text with per-line horizontal alignment matching the
    selected anchor.
  - Batch processing with per-image progress and per-image
    success/error reporting.
  - Honest filename rules:
    `{original}_lumark`, `{original}_{date}`, `{prefix}_{original}`,
    `{original}_{suffix}`. Never overwrites the source file.
  - Latin / Inter is embedded at compile time; CJK (Chinese / Japanese)
    works once you drop `NotoSansTC-Regular.otf` into
    `src-tauri/resources/fonts/` — see that folder's README for the
    direct link. Exporting CJK text without the font returns a clear
    error instead of producing tofu boxes.

## What Does Not Work Yet

- Real invisible watermark embed/extract (Milestone C).
- EXIF preservation (Coming Soon).
- Export rotation. The CSS preview rotates, but the Rust export renders
  text upright. The frontend reflects this honestly; no fake rotation.
- Release installer/package flow.

## Handoff Notes

Before UI work, read:

- `AGENTS.md`
- `docs/claude-ui-redesign-brief.md`
- `docs/ui-redesign-history.md`

Before Milestone B engineering work, wait for human approval of the UI direction. Milestone B should focus on real Rust visible watermark export, tests, and export wiring.
