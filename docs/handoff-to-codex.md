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

## Milestone A.7 UI System Reset

Date: 2026-05-17

### What Was Wrong

- The A.5 interface was improved but still felt like a styled web app inside Tauri.
- The layout was flex-driven and did not define explicit desktop zones for sidebar, workbench, inspector, and taskbar.
- The inspector remained cramped, with stacked controls and labels competing for attention.
- Empty workspace composition still left too much unresolved blank space.
- Several components still relied on native browser control feel, especially select, slider, and color input.
- Long text and status chips had overflow risk at 1280x800.

### What Was Redesigned

- Added `docs/ui-audit-a7.md` with the pre-implementation UI diagnosis and viewport checklist.
- Rebuilt the shell around a strict CSS grid with explicit `sidebar`, `main`, `inspector`, and `taskbar` areas.
- Added A.7 layout utilities for zone surfaces, section cards, muted cards, desktop scrolling, field labels, metadata text, chip rows, and text clamping.
- Tightened desktop constraints for 1280px widths with adjusted sidebar, inspector, gap, and taskbar tokens.
- Redesigned sidebar active states with an accent indicator, stronger alignment, and a more intentional local-only card.
- Redesigned the workspace empty state around the required "Drop images into your private workbench" copy, local-only chip, and helper cards.
- Refined the preview frame with safer watermark wrapping and local/CSS status chips.
- Rebuilt the inspector structure with clearer panel titles and section cards for Text, Style, Placement, and Advanced controls.
- Improved shared controls for shrink behavior and readability: buttons, select, slider, switch, tabs, badges, textarea, and position grid.
- Reworked taskbar status/action layout so it fits more safely at 1280px.
- Updated export copy to explicitly say Milestone A.7 is UI-only and real export starts in Milestone B.
- Updated Settings row layouts and About metadata to use clearer grid/shrink rules.

### Files Changed

- `docs/ui-audit-a7.md`
- `docs/handoff-to-codex.md`
- `src/styles/index.css`
- `src/components/layout/AppShell.tsx`
- `src/components/layout/Sidebar.tsx`
- `src/components/layout/Inspector.tsx`
- `src/components/layout/TaskBar.tsx`
- `src/components/editor/Workspace.tsx`
- `src/components/editor/PreviewCanvas.tsx`
- `src/components/watermark/VisibleWatermarkPanel.tsx`
- `src/components/watermark/InvisibleWatermarkPanel.tsx`
- `src/components/watermark/PositionGrid.tsx`
- `src/components/export/ExportPanel.tsx`
- `src/components/settings/SettingsPanel.tsx`
- `src/components/ui/Badge.tsx`
- `src/components/ui/Button.tsx`
- `src/components/ui/Select.tsx`
- `src/components/ui/Slider.tsx`
- `src/components/ui/Switch.tsx`
- `src/components/ui/Tabs.tsx`

### Validation Commands

- `pnpm build`
- `cargo check` from `src-tauri`
- `git diff --check`
- Controlled `pnpm tauri dev` smoke run
- Chrome headless screenshot smoke at 1280x800 and 1440x900 light mode

### Remaining Rough Spots

- Browser-plugin visual automation was not available in this session, so dark-mode viewport screenshots still need human review in the real app.
- The preview zoom chips remain visual-only status controls.
- The color picker still uses the browser color input for Milestone A.7, but it is wrapped in the refined control system.
- Inspector content can scroll at 1280x800; not every control is visible at once.

### Milestone Boundary

Milestone B and C were not started. No real visible export, real invisible watermarking, EXIF preservation, or backend processing was added.

## UI V2 Layout Redesign

Date: 2026-05-17

### What Changed

- Created `docs/ui-v2-layout-redesign.md` with the diagnosis for why A.7 still failed visually and the new viewport rules.
- Rebuilt the shell proportions around 1280x800 as the primary target.
- Changed the sidebar into a compact icon rail at widths up to 1366px.
- Kept the sidebar expanded with labels on wider desktop viewports.
- Tightened the inspector to a fixed desktop tool-panel width with internal vertical scrolling and no horizontal overflow.
- Reworked the workspace empty state into a stronger centered private workbench composition.
- Kept helper cards horizontal at 1280px so the workspace no longer looks like stacked form rows.
- Shortened taskbar and inspector copy so status text does not compete with controls.
- Updated light mode toward quartz neutral surfaces and dark mode toward graphite/ink.
- Added `scripts/check-ui-overflow.mjs`, a no-dependency Chrome DevTools Protocol overflow checker.
- Added `pnpm check:ui-overflow` for 1280x800 and 1440x900 layout checks.

### Files Changed

- `package.json`
- `scripts/check-ui-overflow.mjs`
- `docs/ui-v2-layout-redesign.md`
- `docs/handoff-to-codex.md`
- `src/styles/index.css`
- `src/components/layout/AppShell.tsx`
- `src/components/layout/Sidebar.tsx`
- `src/components/layout/Inspector.tsx`
- `src/components/layout/TaskBar.tsx`
- `src/components/editor/Workspace.tsx`
- `src/components/editor/PreviewCanvas.tsx`
- `src/components/watermark/VisibleWatermarkPanel.tsx`
- `src/components/watermark/InvisibleWatermarkPanel.tsx`
- `src/components/watermark/PositionGrid.tsx`
- `src/components/export/ExportPanel.tsx`
- `src/components/settings/SettingsPanel.tsx`
- `src/components/presets/PresetList.tsx`
- `src/components/ui/Badge.tsx`
- `src/components/ui/Input.tsx`
- `src/components/ui/Select.tsx`
- `src/components/ui/Slider.tsx`
- `src/components/ui/Switch.tsx`
- `src/components/ui/Tabs.tsx`
- `src/components/ui/Textarea.tsx`

### Validation Commands

- `pnpm build`
- `cargo check` from `src-tauri`
- `pnpm check:ui-overflow`
- `pnpm check:ui-overflow` with `LUMARK_SCREENSHOT_DIR` for light screenshots
- `pnpm check:ui-overflow` with `LUMARK_FORCE_THEME=dark` and `LUMARK_SCREENSHOT_DIR` for dark screenshots
- `git diff --check`
- Controlled `pnpm tauri dev` smoke run

### Known Remaining UI Issues

- Human screenshot review is still required in the real Tauri window, especially with loaded local images.
- The inspector intentionally scrolls vertically at 1280x800.
- Preview zoom chips remain visual-only status controls for Milestone A.
- The color picker still uses the browser-native color input wrapped in the Lumark field treatment.

### Milestone Boundary

Milestone B and C were not started. No real visible export, real invisible watermarking, EXIF preservation, or Rust image processing was added.

## UI V3 Product Flow Redesign

Date: 2026-05-17

### What Changed

- Created `docs/ui-v3-product-flow.md` to document the state-based product flow.
- Split the workspace into separate empty and editor states.
- Added `EmptyWorkbench`, a dedicated start screen for the no-image state.
- Added `useImageImport` so file picking and native Tauri drag/drop can be shared without keeping editor controls visible.
- Changed `AppShell` routing so the right inspector only renders when `sidebarPanel === "workspace"` and images are loaded.
- Changed `AppShell` routing so the bottom taskbar only renders when `sidebarPanel === "workspace"` and images are loaded.
- Kept Presets, Output, and Settings as full main pages with no right inspector.
- Added `OutputPage` so output configuration is a full page instead of a cramped placeholder or inspector-only surface.
- Updated the screenshot checker to generate UI V3 screenshots with `LUMARK_SCREENSHOT_SET=ui-v3`.
- Updated Settings metadata from UI V2 to UI V3.

### Files Changed

- `docs/ui-v3-product-flow.md`
- `docs/handoff-to-codex.md`
- `docs/screenshots/ui-v3-empty-1280x800.png`
- `docs/screenshots/ui-v3-empty-1440x900.png`
- `docs/screenshots/ui-v3-presets-1280x800.png`
- `docs/screenshots/ui-v3-settings-1280x800.png`
- `scripts/check-ui-overflow.mjs`
- `src/styles/index.css`
- `src/components/layout/AppShell.tsx`
- `src/components/editor/EmptyWorkbench.tsx`
- `src/components/editor/Workspace.tsx`
- `src/components/editor/useImageImport.ts`
- `src/components/export/ExportPanel.tsx`
- `src/components/export/OutputPage.tsx`
- `src/components/settings/SettingsPanel.tsx`

### Validation Commands

- `pnpm build`
- `cargo check` from `src-tauri`
- `pnpm check:ui-overflow`
- `pnpm check:ui-overflow` with `LUMARK_SCREENSHOT_SET=ui-v3` and `LUMARK_SCREENSHOT_DIR=docs/screenshots`
- `git diff --check`
- Controlled `pnpm tauri dev` smoke run

### Screenshots Created

- `docs/screenshots/ui-v3-empty-1280x800.png`
- `docs/screenshots/ui-v3-empty-1440x900.png`
- `docs/screenshots/ui-v3-presets-1280x800.png`
- `docs/screenshots/ui-v3-settings-1280x800.png`

### Remaining Rough Spots

- Loaded editor screenshot review still needs real local image files.
- The inspector still scrolls vertically in editor mode at 1280x800.
- Export configuration remains disabled and honest until Milestone B.
- Invisible watermark controls remain configuration-only until Milestone C.

### Milestone Boundary

Milestone B and C were not started. No real visible export, real invisible watermarking, EXIF preservation, or Rust image processing was added.

## UI Handoff To Claude Code

Date: 2026-05-17

### Current Decision

The current UI is not visually accepted. Codex should stop broad visual redesign work for Lumark for now.

The UI branches are useful references, but they are not approved product direction. Do not merge UI redesign branches without human visual approval.

## Claude Studio v3 Checkpoint

Date: 2026-05-18

### Status

Claude Studio v3 UI redesign is **complete and committed** on
`ui-v3-product-flow`. Pending human visual sign-off before merge to
`master`.

### What landed in v3

- Ink-led calm visual language; brand violet restrained to focus rings only.
- Hairline-divided regions instead of stacked cards; presets gallery,
  Output workflow, Settings preferences-pane.
- **Padding cascade bug fixed.** A `* { padding: 0 }` reset outside any
  `@layer` was wiping every Tailwind `.px-*` / `.py-*` utility in the
  app. Removed; remaining base rules wrapped in `@layer base`. Confirmed
  via Chrome CDP `getComputedStyle()`.
- **Dark mode contrast fixed.** `--color-text-on-ink` was light in both
  themes — primary buttons rendered as light-on-light (invisible) in
  dark mode. Now inverts properly; Switch/Slider thumbs use
  cross-theme-safe colors.
- **4-language toggle** in `src/lib/i18n.ts`: English, 日本語, 繁體中文,
  简体中文. Auto-detected from OS, switchable under Settings → Language.
  Zero external dependencies.
- Vite dev port already on `127.0.0.1:1993` (fixes Windows IPv6 EACCES
  on the original 1420).
- Default Chrome debug port in `scripts/check-ui-overflow.mjs` bumped
  from 9433 → 19433 (same Windows reserved-range issue).

### Validation

- `pnpm build` — passes
- `cargo check` (in `src-tauri`) — passes
- `pnpm check:ui-overflow` — clean at 1280×800 and 1440×900

### Next step

After human visual sign-off, Codex is cleared to start **Milestone B**:

1. Real Rust visible watermark export with `imageproc` and `ab_glyph`.
2. Bundled Noto Sans TC for CJK text rendering.
3. PNG / JPG export paths (WebP lossless-only via the Rust `image` crate).
4. 9-grid position math in Rust that matches the preview overlay.
5. Batch processing with per-image success/error results.
6. Tests for all 9 positions and each output format.

Milestone C (invisible watermark LSB) stays out of scope until B ships
and is approved.

### Claude Handoff

Claude Code / Claude Sonnet should own the next UI redesign pass.

Primary brief:

- `docs/claude-ui-redesign-brief.md`

Supporting history:

- `docs/ui-redesign-history.md`
- `docs/ui-audit-a7.md`
- `docs/ui-v2-layout-redesign.md`
- `docs/ui-v3-product-flow.md`
- `docs/screenshots/`

### Milestone B Gate

Do not proceed to Milestone B until a human approves either:

- Keep the current UI and implement export, or
- Claude completes a UI redesign that is accepted for Milestone B engineering.

After UI approval, Codex's next engineering task is Milestone B: real Rust visible watermark export, tests, and export wiring.

### Boundary

Milestone B and C are still not started. No real visible export, real invisible watermarking, EXIF preservation, or Rust image processing should be added during UI handoff preparation.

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
