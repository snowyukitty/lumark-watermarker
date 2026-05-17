# Lumark v0.1 Handoff

Date: 2026-05-17

## Audit Summary

- The folder is not currently a Git repository. `git status --short` and `git branch --show-current` both fail with `fatal: not a git repository`.
- The project already had a Tauri v2, React, TypeScript, Tailwind v4, pnpm skeleton.
- Existing work included the main desktop layout, Zustand state, built-in presets, token replacement, native Tauri drag/drop, image metadata loading, preview image rendering with `convertFileSrc`, and CSS visible watermark overlay.
- No `docs/`, `AGENTS.md`, `implementation_plan.md`, or previous handoff file existed.

## Changes Made

- Fixed strict TypeScript build blockers from unused imports/variables.
- Updated Tauri drag/drop handling to use the current `leave` event instead of an invalid `cancel` event.
- Kept supported input claims aligned with the Rust metadata loader: PNG, JPG, JPEG, and WebP.
- Added `mode: "embed" | "extract"` to invisible watermark state.
- Added invisible watermark mode UI and explicit Beta/Experimental warnings.
- Kept invisible watermark processing configuration-only for Milestone A.
- Added default output format settings and wired it to the export config.
- Added a Settings experimental features section with disabled real processing controls.
- Marked export as preview-only and disabled the task bar export action so Milestone A does not imply real processing works.
- Expanded preset preview UI to show visible and hidden templates separately.
- Changed custom preset save/load wrappers to localStorage instead of nonexistent Tauri preset commands.
- Added this handoff document and `AGENTS.md`.

## Verification

- `pnpm install --frozen-lockfile`: passed.
- `pnpm build`: passed.
- `cargo check` in `src-tauri`: passed.

## Milestone A Status

Milestone A is functionally complete after the current changes.

Completed:

- Tauri v2 + React + TypeScript + Tailwind v4 + pnpm skeleton.
- Polished desktop GUI shell with left sidebar, central workspace, right inspector, and bottom task bar.
- Workspace, Visible, Invisible, Presets, Export, and Settings panels.
- Light, dark, and system theme support.
- TypeScript types and Zustand state model.
- Built-in presets:
  - ID Verification
  - Platform Only
  - Contract Review
  - Portfolio Protection
  - Social Post
  - Bank Account Opening
  - Visa Application
- Separate `visibleMarkText` and `hiddenMarkText`.
- Token support for `{purpose}`, `{platform}`, `{name}`, `{handle}`, and `{date}`.
- Native Tauri drag/drop and file picker loading paths.
- Image list storing file paths and metadata only.
- Preview canvas rendering the selected local image via `convertFileSrc`.
- CSS/HTML visible watermark overlay with 9-grid position support.
- Visible watermark controls for text, font size, opacity, rotation, color, position, and margin.
- Invisible watermark panel marked Beta/Experimental with enable toggle, embed/extract mode, hidden text, and warnings.
- Export panel with PNG/JPG/WebP, disabled quality for PNG/WebP, filename rules, output folder picker, and disabled EXIF preservation.
- Settings panel with theme, default output format, local-first statement, and experimental features.
- Minimal Rust `load_images` command returning metadata.
- Custom preset save/load helpers backed by frontend localStorage.

## Known Boundaries

- Real visible watermark export is not implemented in Milestone A.
- Real invisible watermark embed/extract is not implemented in Milestone A.
- EXIF preservation is disabled and marked Coming Soon.
- WebP is treated as lossless-only in the UI.
- The task bar export button is intentionally disabled until Milestone B.

## Milestone A.5 UI Polish

Date: 2026-05-17

### What Changed

- Initialized Git and committed the completed Milestone A baseline as `Milestone A complete baseline`.
- Reworked the design system around warm neutral light-mode surfaces and graphite dark-mode surfaces.
- Added refined surface, field, border, shadow, focus, trust, and typography utilities in `src/styles/index.css`.
- Redesigned the app shell with a softer desktop background, elevated sidebar, framed workspace surface, elevated inspector, and floating status/action bar.
- Restyled shared UI controls so buttons, inputs, textareas, selects, sliders, switches, tabs, and badges no longer look like default HTML controls.
- Added a reusable textarea control for multiline visible/hidden mark text.
- Rebuilt the empty workspace as a more intentional private dropzone with local-only trust messaging and small helper cards.
- Improved preview framing with a Lumark Preview chip, CSS-overlay status, soft checkerboard frame, and image metadata footer.
- Redesigned the visible, invisible, and export inspector panels as compact premium control sections.
- Redesigned the position grid as a tactile 3x3 control.
- Redesigned settings into polished cards and rows with privacy, defaults, appearance, experimental, and about sections.
- Redesigned presets into a wider product surface with token cards and visible/hidden preview snippets per preset.
- Kept export disabled and honest for Milestone B.

### Files Changed

- `src/styles/index.css`
- `src/components/ui/Button.tsx`
- `src/components/ui/Input.tsx`
- `src/components/ui/Textarea.tsx`
- `src/components/ui/Select.tsx`
- `src/components/ui/Slider.tsx`
- `src/components/ui/Switch.tsx`
- `src/components/ui/Tabs.tsx`
- `src/components/ui/Badge.tsx`
- `src/components/layout/AppShell.tsx`
- `src/components/layout/Sidebar.tsx`
- `src/components/layout/Inspector.tsx`
- `src/components/layout/TaskBar.tsx`
- `src/components/editor/Workspace.tsx`
- `src/components/editor/PreviewCanvas.tsx`
- `src/components/watermark/VisibleWatermarkPanel.tsx`
- `src/components/watermark/InvisibleWatermarkPanel.tsx`
- `src/components/watermark/PositionGrid.tsx`
- `src/components/presets/PresetList.tsx`
- `src/components/export/ExportPanel.tsx`
- `src/components/settings/SettingsPanel.tsx`

### Known UI Limitations

- The zoom chips in the preview area are visual-only status controls for Milestone A.5.
- The export surface is polished but still disabled because real export belongs to Milestone B.
- Invisible watermark controls remain configuration-only; real embed/extract belongs to Milestone C.
- No new custom app icon or branded bitmap artwork was added.

### What Remains Before Milestone B

- Commit or review the A.5 UI polish changes after visual approval.
- Keep the backend unchanged until starting the real visible export implementation.
- Start Milestone B with Rust visible watermark rendering, bundled CJK font support, format handling, batch processing, and 9-grid tests.

## Exact Next Steps For Milestone B

1. Add real Rust visible watermark export commands using `imageproc` and `ab_glyph`.
2. Bundle Noto Sans TC for CJK text rendering.
3. Implement PNG and JPG export paths.
4. Keep WebP export lossless-only if using the Rust `image` crate.
5. Wire frontend export action to a real Tauri command that accepts image paths, not image IDs.
6. Implement 9-grid position math in Rust to match the preview.
7. Add batch processing with per-image success/error results.
8. Add focused tests for all 9 positions and output format behavior.
9. Keep invisible watermark work out of Milestone B unless explicitly approved.
