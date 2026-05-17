# Lumark Agent Notes

## Scope

Lumark v0.1 is a local-first desktop watermark tool built with Tauri v2, React, TypeScript, Tailwind CSS v4, Rust, and pnpm.

Milestone A is complete. Do not start Milestone B or C work without explicit approval.

## Product Rules

- Local-first and privacy-first.
- No cloud upload.
- No login.
- No fake success states.
- Store image paths and metadata, not full-resolution base64.
- Keep `visibleMarkText` and `hiddenMarkText` separate.
- Tauri commands should accept `imagePath` values unless a backend session store is deliberately added.
- Invisible watermarking is Beta/Experimental.
- EXIF preservation is Coming Soon and disabled for v0.1.
- WebP is lossless-only for the Rust `image` crate path; keep its quality slider disabled.

## Milestone Boundaries

Milestone A:

- GUI shell, state, presets, tokens, preview overlay, file loading, and stubbed processing boundaries.
- No real Rust visible export.
- No real invisible watermark embed/extract.

Milestone B:

- Real visible text watermark export with `imageproc` and `ab_glyph`.
- Bundled Noto Sans TC for CJK text rendering.
- PNG/JPG export and WebP lossless behavior.
- 9-grid position tests and batch processing.

Milestone C:

- PNG-only invisible watermark LSB prototype.
- Embed/extract, CRC/capacity checks, round-trip tests, and documentation.

## Development Commands

- Install: `pnpm install --frozen-lockfile`
- Frontend build: `pnpm build`
- Rust check: `cargo check` from `src-tauri`
- Desktop dev: `pnpm tauri dev`

## Current Verification

As of 2026-05-17:

- `pnpm install --frozen-lockfile` passes.
- `pnpm build` passes.
- `cargo check` in `src-tauri` passes.

## UI Ownership / Visual Design Handoff

- Codex should no longer attempt broad visual/UI redesign for Lumark unless explicitly requested.
- Claude Code / Claude Sonnet is preferred for UI and product design work.
- Codex is preferred for later Milestone B engineering work: Rust visible export, tests, CI, packaging, and build/release hardening.
- UI branches created by Codex are reference material only.
- Do not merge UI redesign branches without human visual approval.
- Before UI work, read `docs/claude-ui-redesign-brief.md` and `docs/ui-redesign-history.md`.
