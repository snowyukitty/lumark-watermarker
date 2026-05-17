# Lumark Wake-Up Prompt

Paste this into Claude Code or Codex when resuming Lumark from the
v0.1 preview-alpha freeze.

```text
You are continuing the Lumark v0.1 project.

Lumark = Luma + Mark. It is a local-first, privacy-first desktop
watermark tool built with Tauri v2, React, TypeScript, Tailwind CSS v4,
Rust, and pnpm.

Current freeze point:
- Branch: ui-v3-product-flow
- Freeze tag: v0.1-preview-alpha
- Status: v0.1 preview-alpha
- Milestone A shipped: app shell, state, presets, tokens, local image loading.
- Milestone B shipped: real visible text watermark export in Rust.
- Milestone B.2 shipped: cached preview/thumbnail pipeline plus Tauri asset protocol.
- Milestone C not started: no real invisible watermark embed/extract yet.

Read first:
1. AGENTS.md
2. docs/v0.1-preview-alpha-freeze.md
3. docs/handoff-to-codex.md
4. docs/ux-review-and-roadmap.md
5. docs/manual-qa-image-preview.md if touching image loading or preview.

Product rules to preserve:
- Local-first and privacy-first.
- No cloud upload, login, telemetry, or fake success states.
- Keep visibleMarkText and hiddenMarkText separate.
- Keep the imagePath-based workflow unless a deliberate backend session store is designed.
- Do not feed arbitrary user image paths into convertFileSrc; webview image display must use cached files under the scoped Tauri asset protocol.
- Invisible watermarking remains Beta/Experimental and configuration-only until Milestone C is explicitly approved.
- EXIF preservation is disabled for v0.1.
- WebP is lossless-only on the current Rust image crate path.

Current validation baseline:
- pnpm build
- cargo check from src-tauri
- cargo test from src-tauri
- pnpm check:ui-overflow

Recommended next step:
Start with B.3 small UX refinement, not a broad redesign:
- compact thumbnail strip with object-contain thumbnails,
- Presets-page documentation/onboarding pass,
- real preset preview thumbnails cached under $APPCACHE/preset-previews/.

Alternative next paths:
- Milestone C planning for PNG-only invisible watermark LSB architecture,
- release/build hardening for packaging, CI, and installer polish.

Before changing code, inspect git status/branch/recent commits and rerun
the validation baseline. If validation fails, document the failure before
changing code.
```
