# Lumark

Lumark = Luma + Mark.

Lumark is a local-first, privacy-first desktop watermark tool for Windows first and macOS later. It is built with Tauri v2, React, TypeScript, Tailwind CSS v4, Rust, and pnpm.

## Current Status

Lumark v0.1 has Milestone A functionality in place, but the UI is not visually accepted yet. The current interface should be treated as a functional scaffold for the next UI redesign, not as final product direction.

Real image export, real invisible watermark processing, EXIF preservation, and release installers are not implemented yet.

## Run Locally

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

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
- Export configuration UI with honest disabled processing state.

## What Does Not Work Yet

- Real visible watermark export.
- Real invisible watermark embed/extract.
- EXIF preservation.
- Batch processing.
- Release installer/package flow.

## Handoff Notes

Before UI work, read:

- `AGENTS.md`
- `docs/claude-ui-redesign-brief.md`
- `docs/ui-redesign-history.md`

Before Milestone B engineering work, wait for human approval of the UI direction. Milestone B should focus on real Rust visible watermark export, tests, and export wiring.
