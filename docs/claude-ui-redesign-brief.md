# Claude Code UI Redesign Brief

Read this first before doing Lumark UI work.

## Project Identity

Lumark = Luma + Mark.

Lumark is a local-first, privacy-first desktop watermark tool for Windows first and macOS later.

Stack:

- Tauri v2
- React
- TypeScript
- Tailwind CSS v4
- Rust backend
- pnpm

## Current State

- Milestone A functionality exists.
- The UI is not acceptable.
- Treat the current UI as a rough functional scaffold, not a design to polish.
- Real visible export is not implemented.
- Real invisible watermark processing is not implemented.
- EXIF preservation is disabled / Coming Soon.
- WebP is lossless-only for the planned Rust `image` crate path.

## Hard Product Rules

- No cloud upload.
- No login.
- No fake success states.
- Keep `visibleMarkText` and `hiddenMarkText` separate.
- Store file paths and metadata, not full-resolution base64.
- Tauri commands should use `imagePath`, not `imageId`, unless a backend session store is explicitly implemented.
- Invisible watermark remains Beta / Experimental.
- Export remains disabled until Milestone B.
- EXIF preservation remains disabled / Coming Soon for v0.1.

## What Claude Code Should Do

- Redesign the UI from product flow and information architecture.
- It may restructure layout and components significantly.
- It should create a new visual direction that feels like a real product.
- It should not start Milestone B or C.
- It should not implement Rust export.
- It should not implement real invisible watermark processing.
- It should not fake export or fake processing success.

## UI Redesign Goals

Lumark should feel:

- Modern 2026 desktop app
- Premium but minimal
- Calm and spacious
- Focused
- Local-first
- Trustworthy
- Creator-tool-like
- Desktop-native-like

Lumark should not feel:

- SaaS dashboard
- Default Tailwind
- Old Windows utility
- Beige admin panel
- Starter UI
- Cheap web form inside Tauri

## Core Product Flow

Start from these product states:

1. Start / no images
2. Editor / images loaded
3. Presets page
4. Output page
5. Settings page

Rules:

- Empty start screen should not show the right inspector.
- Empty start screen should not show the bottom export taskbar.
- Empty start screen should be a beautiful private workbench onboarding screen.
- Editor inspector should only appear after an image is loaded.
- Presets, Output, and Settings should be proper pages, not cramped inspector content.
- 1280x800 must look good.
- 1440x900 must look good.
- No text overflow.
- No clipped controls.
- No horizontal scrollbar.

## Current Visual Problems

- Cheap and old feeling.
- Overly plain surfaces.
- Weak visual hierarchy.
- Wrong layout instincts around empty state.
- Sidebar feels like a basic icon strip.
- Empty workspace does not feel emotionally designed.
- Inspector and control density are poor when visible.
- UI lacks product personality.
- The whole app still feels like a web scaffold in a Tauri window.

## Suggested Approach

- Redesign `AppShell` around product states, not one universal editor frame.
- Reduce technical milestone labels from user-facing UI.
- Use fewer panels in the empty state.
- Give the workspace a strong central product composition.
- Keep controls hidden until they are useful.
- Create a real design system for spacing, typography, surfaces, interactive states, and disabled states.
- Preserve the current functionality and state model unless a local refactor is needed for the UI.

## Acceptance Criteria

- Empty no-image screen screenshot has no right inspector.
- Empty no-image screen screenshot has no bottom export bar.
- At 1280x800 there is no overflow.
- App feels like a real product.
- Presets page feels useful.
- Settings page feels designed.
- Export remains honest and disabled until Milestone B.
- `pnpm build` passes.
- `cargo check` from `src-tauri` passes.
- Milestone B/C are not started.

## Reference Material

- `docs/ui-redesign-history.md`
- `docs/handoff-to-codex.md`
- `docs/ui-audit-a7.md`
- `docs/ui-v2-layout-redesign.md`
- `docs/ui-v3-product-flow.md`
- `docs/screenshots/`

The existing UI branches are reference material only. Do not treat them as approved design direction.
