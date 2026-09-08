# Lumark v0.1 Handoff

Current handoff: [2026-09-08 Batch Confidence](session-2026-09-08-batch-confidence.md).
The dated entries below are historical engineering logs. Read the
[current snapshot](v0.1-preview-alpha-freeze.md) before resuming.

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

## Milestone B — visible export

Date: 2026-05-18

### What landed

Real visible-watermark export is now wired end-to-end. The frontend
Export button invokes a real Rust command; nothing fakes success.

Rust engine (`src-tauri/src/engine/`):

- `fonts.rs` — embeds Inter (Latin) at compile time from
  `public/fonts/Inter-VariableFont_opsz,wght.ttf`; loads
  `NotoSansTC-Regular.otf` from `src-tauri/resources/fonts/` at runtime
  when present. `Fonts::font_for(text)` returns the right font for the
  string, or a clear error when the text needs CJK and no CJK font is
  available. ab_glyph is used (not rusttype).
- `visible.rs` — pure renderer. Pixel-accurate 9-grid placement,
  per-line horizontal alignment for multi-line text, hex colour parsing
  (`#RGB` and `#RRGGBB`), opacity 0–100. **Rotation is intentionally
  ignored in the export** in v0.1 — the preview overlay rotates via
  CSS, but the renderer draws upright text. This is documented in the
  source and the README so no user is surprised.
- `export.rs` — pure filename rule builder + format encoders. PNG and
  WebP are lossless; JPG uses the quality slider clamped to 1–100. The
  exporter refuses to overwrite the source file and refuses to write
  when the output directory is missing / empty.

Tauri commands (`src-tauri/src/commands/`):

- `visible_watermark::apply_visible_watermark` — single image, returns
  `ProcessingResult`.
- `batch::process_batch` — many images, streams per-image
  `BatchProgress` over a Tauri `Channel`, returns
  `Vec<ProcessingResult>` once done. One failure does not abort the
  batch.

Frontend (`src/lib/`):

- `tauri.ts` — real wrappers for both commands. The invisible watermark
  helpers throw a clear "Milestone C" error if called; no fake success.
- `useExport.ts` — pure eligibility check (`images > 0 ∧
  visibleMarkText.trim() ∧ outputDir`) plus a `startExport()` action
  that emits progress into the store.
- Store now has `exportRun: { active, progress, results, error }`.
- `OutputPage.tsx` Export button is honestly disabled with a reason
  string until eligibility passes; shows per-image success / failure
  rows with the actual written path or error message.
- `TaskBar.tsx` Export button is also wired and shows live
  `current / total` progress while running.

Hidden mark text is **not** passed to any backend command; if the user
toggles the hidden mark on and enters text, the Output page surfaces a
banner explaining it will not be embedded until Milestone C.

### Tests (28 passing)

- `engine::visible::tests` — all 9 grid positions, clamped overflow,
  hex colour short / long form, empty-text no-op, render leaves dark
  pixels.
- `engine::export::tests` — all 4 filename rules, default-when-empty
  custom segment, output-dir rejection, PNG / JPG roundtrip on disk.
- `engine::fonts::tests` — Inter loads, CJK detection heuristic,
  CJK-without-font error path.

Avoided: pixel-perfect antialiasing assertions (brittle), encoder
quality bit comparisons (encoder-dependent).

### Validation

- `pnpm build` — passes
- `cargo check` (src-tauri) — passes
- `cargo test` (src-tauri) — 28 / 28 passing
- `pnpm check:ui-overflow` — clean at 1280×800 and 1440×900
- `git diff --check` — clean (LF/CRLF notices only, no whitespace
  errors)

### Known limitations carried into B → C handoff

1. **Rotation** is preview-only; the Rust renderer ignores
   `VisibleConfig.rotation`. Honest in the UI; can be added later via
   `imageproc::geometric_transformations::rotate_about_center` with a
   transparent text-layer composite.
2. **WebP quality** is fixed (lossless). To support lossy WebP we
   would need the `webp` crate (libwebp bindings) or a `cwebp` shell —
   both deferred.
3. **EXIF preservation** is still disabled. The `preserve_exif` flag
   is accepted from the frontend but always treated as `false`.
4. **CJK font** is not bundled — the user must drop
   `NotoSansTC-Regular.otf` into `src-tauri/resources/fonts/`. The
   export command errors clearly when the file is missing, instead of
   producing tofu boxes.
5. **Invisible watermark** is unchanged: still configuration-only,
   still Beta in the UI, still no embed / extract. Milestone C work.

### Next step

After Milestone B is signed off:

- **Milestone C** — PNG-only invisible watermark LSB prototype.
  - `engine::invisible::embed` / `extract` (LSB on RGB channels, header
    with CRC + version + capacity check).
  - `commands::invisible_watermark::{embed,extract}` Tauri wrappers.
  - Wire the hidden-mark text into the existing batch when enabled and
    the format is PNG (the export pipeline already forces PNG in that
    case).
  - Round-trip tests + documentation update.

Nothing in v0.1 should fake either feature.

## Milestone B.2 — image preview + editor layout fix

Date: 2026-05-18

### The bug

In the real Tauri window, after picking a PNG / JPG the central canvas
showed a broken-image icon with the filename as alt text, and the left
strip thumbnail was a blank tile. `pnpm check:ui-overflow` could not
catch this because the headless overflow checker never loads real
files through Tauri's asset protocol.

### Root cause

`tauri.conf.json` had `security.csp: null` but **no `assetProtocol`
block at all**. In Tauri 2 the asset protocol is opt-in:

- The `tauri` crate must be built with the `protocol-asset` feature.
- `security.assetProtocol.enable` must be `true`.
- `security.assetProtocol.scope` must list which paths the webview is
  allowed to fetch via `convertFileSrc()`.

Without those, `convertFileSrc(localPath)` returns a
`http://asset.localhost/...` URL on Windows but the actual fetch is
denied — hence the broken image.

### The fix

Two changes that work together:

1. **Generate cached preview files in Rust** (`src-tauri/src/commands/images.rs`).
   On every `load_images` call, for each picked source file we:
   - Read metadata (size, mtime, dimensions).
   - Compute a stable cache key from `path + size + mtime`.
   - If a thumbnail / preview JPG for that key doesn't already exist in
     the app cache, decode the source once and write both sizes:
     - **thumbnail**: ≤ 320 px on the longest edge.
     - **preview**:  ≤ 2000 px on the longest edge.
   - Return the absolute cache paths back to the frontend as
     `thumbnailPath` / `previewPath`.

   Source paths are still returned as `path` — only the Rust export
   pipeline opens them. The frontend never feeds the original path into
   `convertFileSrc`.

2. **Enable the asset protocol with a narrow scope**:

   ```jsonc
   "security": {
     "csp": null,
     "assetProtocol": {
       "enable": true,
       "scope": [
         "$APPCACHE/**",
         "$APPDATA/**",
         "$APPLOCALDATA/**"
       ]
     }
   }
   ```

   And on the `tauri` crate:

   ```toml
   tauri = { version = "2", features = ["protocol-asset"] }
   ```

   The scope is intentionally limited to the app's own directories.
   Arbitrary user paths are **not** in scope; only files Lumark itself
   writes are reachable from the webview. That keeps the original
   security posture intact — the webview can't read random user files.

### Frontend wiring

- `ImageItem` (`src/lib/types.ts`) gained optional `thumbnailPath` and
  `previewPath`. The original `path` field is documented as
  Rust-only / unsafe for `convertFileSrc`.
- `Workspace` uses `thumbnailPath` for sidebar tiles; a new `<Thumb>`
  component shows an `ImageOff` placeholder if the source is missing
  or fails to load.
- `PreviewCanvas` uses `previewPath`. On load error it switches to a
  polished "Preview unavailable" card with body copy explaining that
  export will still use the original file. No raw broken-image icon
  ever reaches the user.
- New i18n keys `preview.unavailableTitle` / `preview.unavailableBody`
  across all four locales.
- Image strip width bumped from 176 px → 208 px (and 200 px → 232 px
  at 1440+ widths) so filenames and dimensions have room to breathe.

### Tests added (7, all in `engine::cache_key` / `render_resized` paths)

- `cache_key_is_deterministic_for_same_inputs`
- `cache_key_changes_when_size_changes`
- `cache_key_changes_when_mtime_changes`
- `cache_key_changes_when_path_changes`
- `render_resized_downscales_large_image`
- `render_resized_keeps_small_image_intact`
- `render_resized_is_idempotent_on_existing_file` (cache-hit path)

Total Rust tests: **35 / 35 passing** (28 from Milestone B + 7 new).

### Manual QA

A new checklist lives at `docs/manual-qa-image-preview.md`. It covers
PNG / JPG / WebP, CJK filenames, asset-protocol behaviour in DevTools,
the graceful fallback when the cache file is missing, and the
loaded-editor layout at both 1280×800 and 1440×900.

This must be run after any change to image loading, preview rendering,
or the asset protocol configuration — `pnpm check:ui-overflow` does
not exercise the Tauri asset protocol.

### What didn't change

- Hidden mark stays separate, configuration-only.
- EXIF preservation stays disabled.
- Milestone C invisible watermark stays out of scope.
- No cloud upload, no base64 in Zustand.
- The original `image.path` field is still what the visible-export
  pipeline opens.

## UX review & roadmap (2026-05-18, audit-only)

See **`docs/ux-review-and-roadmap.md`** for a full audit of the
loaded-editor state from real Tauri screenshots, a survey of eight
comparable watermark tools (PhotoBulk / uMark / Visual Watermark /
iWatermark+ / ImageMagick / digiKam / darktable / watermark-image
Rust crate), and a prioritized 3-sprint roadmap.

Headline items the next sprint should pick up first (all P0):

- **Compact thumbnail strip.** Current 4:3 cover-cropped tiles read
  as oversized gallery cards. Switch to a row layout with a 60×60
  contain-fit thumb so 10+ images fit without scrolling. Filename
  gets a 2-line clamp + full-name tooltip.
- **Presets page documentation pass.** The page assumes the user
  already knows what a preset / token / category is. Add a "How
  presets work" intro, a one-line description per category, a tokens
  explainer, and auto-navigate to Workspace after Apply.
- **Real preset preview thumbnails.** Render each preset onto a
  generic sample image once at startup, cache in
  `$APPCACHE/preset-previews/`, show the cached PNG on each preset
  card. Single biggest learning gap closed.

Sections 3.B and 3.C of the roadmap cover drag-to-position, image
watermark, tile/repeat mode, recent files, profiles, CLI mode, and
EXIF-aware filename tokens — all sized so a single engineer can pick
up one ticket cold.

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

## v0.1 Preview-Alpha Freeze

Date: 2026-05-18

### Status

Lumark is now at a meaningful v0.1 preview-alpha freeze point.
Milestone A, Milestone B, and Milestone B.2 are shipped. Milestone C is
still not started.

The canonical freeze snapshot is:

- `docs/v0.1-preview-alpha-freeze.md`

The paste-ready future-session prompt is:

- `docs/wake-up-prompt.md`

### Current Branch / Freeze Target

- Branch: `ui-v3-product-flow`
- Intended freeze tag: `v0.1-preview-alpha`
- Latest pre-freeze commit: `e5c3115` (`docs: UX review of loaded-editor state + product roadmap`)

### What changed in the freeze docs pass

- Updated `AGENTS.md` from Milestone-A-era guidance to the actual
  v0.1 preview-alpha state.
- Updated `README.md` so the GitHub landing page reflects real visible
  export, the cached preview pipeline, honest limitations, validation,
  and the next UX roadmap.
- Added `docs/v0.1-preview-alpha-freeze.md` as the single-page project
  state snapshot.
- Added `docs/wake-up-prompt.md` so future Claude Code / Codex sessions
  can resume without relying on chat history.

### Recommended Next Step

Default to a small B.3 UX refinement pass:

1. Compact thumbnail strip.
2. Presets-page onboarding/documentation.
3. Real preset preview thumbnails.

Avoid another broad UI redesign unless there is explicit human visual
direction. Keep Milestone C planning separate from B.3 polish work.

## Dev port migration 1993 → 19993

Date: 2026-05-19

### Why

The original Lumark Vite port `1993` was chosen because it sat
between the common Windows excluded TCP ranges (1356-1455 …
1880-1979). On some Windows boxes the excluded window has since
grown to cover `1949-2048`, swallowing `1993` itself and producing
`Error: listen EACCES: permission denied 127.0.0.1:1993` on
`pnpm dev` / `pnpm tauri dev`.

### Fix

The Vite + Tauri dev port is now **`19993`**. The "1993" suffix
preserves the original Lumark intent while sitting well above the
low ranges Windows tends to allocate exclusions in.

### Files touched

- `vite.config.ts` — `server.port` and (mobile) HMR port.
- `src-tauri/tauri.conf.json` — `devUrl`.
- `scripts/check-ui-overflow.mjs` — default `LUMARK_URL` and the
  `pnpm dev --port` args used when `LUMARK_URL` is unset.
- `README.md`, `docs/usage-guide.md`,
  `docs/manual-qa-image-preview.md`,
  `docs/v0.1-preview-alpha-freeze.md` — dev-port references and
  troubleshooting copy.

### Not touched

- Product behaviour, UI, watermark engine, preset preview
  pipeline, release configuration, Milestone C — all unchanged.
- The historical line above (`Vite dev port already on
  127.0.0.1:1993`) is left as-is — it was an accurate statement at
  the v3 checkpoint.

### Workaround if 19993 also EACCESes on your box

Run `netsh interface ipv4 show excludedportrange protocol=tcp` and
pick a free high port outside every listed range. Update the same
two source-of-truth locations (`vite.config.ts` `server.port` and
`src-tauri/tauri.conf.json` `devUrl`) to match. The script default
in `scripts/check-ui-overflow.mjs` falls back to `LUMARK_URL` if
set, so for one-off runs you can override via
`LUMARK_URL=http://127.0.0.1:<port>/ pnpm check:ui-overflow`
without editing the file.

## B.10 Honest cleanup pass

Date: 2026-05-21
Commit: `cf6befe` on `ui-v3-product-flow`.

### Why this pass existed

A full read-through of the repo turned up a handful of small but
real defects (undefined CSS tokens used in `Toast.tsx`, a hard-coded
persist key in `AppErrorBoundary.tsx`, a `<span role=button>` nested
inside a `<button>` in the workspace row, `clearImages` with no
confirm) plus a meaningful amount of dead code (two whole Tauri
commands that no frontend code path called, two unused UI primitives,
a half-finished PNG-force removal still sitting on the working tree).
The cleanup happened in one bundle because the changes share a
single product value — "no fake states, no quiet lies" — and
splitting them would have been more PR overhead than the work.

### Bug bundle

- `src/components/ui/Toast.tsx`: error-toast icon referenced
  `--color-warning` which is **not defined** in `src/styles/index.css`
  (the project uses `--color-warn`), so the hard-coded fallback red
  `0 70% 50%` was always painted regardless of theme. Worse: an
  amber-warn hue for a `role="alert"` toast is the wrong semantic.
  Aligned to `--color-danger`. Focus rings on action / dismiss
  buttons referenced `--color-focus` which is also undefined; aligned
  to `var(--ring-focus)` like `Button.tsx` and `Switch.tsx`.
- `src/components/ui/AppErrorBoundary.tsx`: the "Reset preferences
  and reload" button hard-coded `"lumark.store.v1"`. If `STORE_KEY`
  in `store.ts` ever bumps, the reset silently no-ops. Now imports
  the same constant; `STORE_KEY` was exported from `store.ts` for
  this purpose.
- `src/components/editor/Workspace.tsx`: the row "remove" affordance
  was a `<span role="button">` nested inside the row's main
  `<button>`. Nested interactive descendants are invalid HTML and
  silently break keyboard navigation + screen readers. Restructured
  the row so `<li>` carries `group relative` and holds the row
  button and the remove button as siblings. Keyboard reach via
  `focus-visible:opacity-100`.
- `src/components/editor/Workspace.tsx`: `clearImages` had no
  confirm. Added a `window.confirm` mirroring the settings-reset
  pattern. Disabled when `images.length === 0`. New i18n key
  `workspace.clearConfirm` in all four locales.
- `src-tauri/src/commands/images.rs`: `load_images` previously logged
  decode / metadata failures only to stderr and silently dropped the
  files. Changed the return type to `LoadImagesResult { items,
  skipped }`; `src/components/editor/useImageImport.ts` now toasts a
  summary of skipped files. Toast strings:
  `toast.loadSkippedOne` + `toast.loadSkippedMany` in all four
  locales. `src/lib/useAppShortcuts.ts` was refactored to delegate
  to `useImageImport.openFiles` so the keyboard `Cmd+O` flow uses
  the same toast handling as the mouse picker.

### Half-finished PNG-force removal — finished

The hidden-mark PNG-force coercion was already partially removed on
the working tree (`OutputPage.tsx`, `TaskBar.tsx`,
`InvisibleWatermarkPanel.tsx`). Finished the cleanup:

- `src/components/export/OutputPage.tsx`: removed the dead
  `effectiveFormat` rename — it was just `= config.format`. Updated
  the three remaining call sites to read `config.format` directly.
- `src/lib/i18n.ts`: deleted 12 dead i18n strings —
  `action.pngForced`, `hidden.pngForcedTitle`, `hidden.pngForcedBody`
  across en / ja / zh-TW / zh-CN.

### Dead-code purge

The honest-disabled-states rule extends to leaving no IPC surface
registered that nothing calls. Removed:

- `src/components/ui/Tabs.tsx`, `src/components/ui/Badge.tsx` —
  defined but never imported.
- `src/lib/store.ts`: `inspectorTab` + `setInspectorTab` (set,
  never read).
- `src/lib/types.ts`: `HiddenMarkExtractResult`, `InspectorTab`.
- `src/lib/tauri.ts`: `applyVisibleWatermark`, `renderLivePreview`,
  `LivePreviewRequest`, `embedInvisibleWatermark`,
  `extractInvisibleWatermark`, `generatePreview` — all unused.
- `src-tauri/src/commands/visible_watermark.rs` — `apply_visible_watermark`
  was registered as a Tauri command but no frontend caller. Removed
  the file; `ProcessingResult` moved into `batch.rs` (its only
  remaining consumer).
- `src-tauri/src/commands/live_preview.rs` — the B.7.2 legacy
  server-side preview command was already documented as "preserved
  but unused" since B.8. Keeping IPC registered widens the surface
  for no payoff. Removed the file, the `manage(LivePreviewState)`
  call, the `LivePreviewState` type, the matching `invoke_handler!`
  entry, and the `commands/mod.rs` declaration.

### Verification

- `cargo test --workspace`: **75 / 75 pass** (was 83; -8 = the
  deleted `live_preview` cache-key tests).
- `pnpm exec tsc --noEmit`: clean.
- `pnpm build`: 1665 modules, no warnings.
- `pnpm check:ui-overflow`: clean at 1280×800 + 1440×900.
- `pnpm qa:image`: 3 reference outputs written.
- `crates/engine/` untouched → no `pnpm wasm:build` needed.

### Net

22 files changed, -467 lines.

## B.10.1 Preview drag handle + Settings shortcut help

Date: 2026-05-21
Commit: `449c018` on `ui-v3-product-flow`.

Three focused UX refinements on the editor canvas and Settings page.
Single-renderer WYSIWYG architecture unchanged.

### U1 — Drag threshold (8 CSS px)

`src/components/editor/PreviewCanvas.tsx`: the pre-B.10.1 behaviour
was "any pointerdown on the canvas snaps the watermark to that
point." Casual inspection clicks were therefore destructive.
Introduced a small pointer state machine
(`idle` / `pending` / `active`) stored in a ref. Pointerdown parks
in `pending` and records the down coordinates without writing to
the config. A subsequent pointermove only commits to `active` (and
writes the first position) once squared distance from the down
point exceeds `DRAG_THRESHOLD_PX = 8`. Squared compare keeps
pointermove sqrt-free. Pointer capture is still taken on down so
moves continue to be delivered when the cursor leaves the canvas.

### U4 — requestAnimationFrame coalesce

`src/components/editor/PreviewCanvas.tsx`: the synchronous WASM
render inside `useLayoutEffect` ran once per `config` change. A
sustained drag fires `setConfig` per pointermove (often every few
ms); each WASM render takes 15-40 ms on a 1000×667 buffer. Renders
piled up, dropping frames.

Replaced with a single-coalescer rAF pattern:

- The effect writes the latest `{ config, renderBuffer, wasmReady }`
  to a ref every tick.
- If a frame is already pending, the effect bails — its callback
  will read the freshest inputs at fire time.
- If no frame is pending, the effect schedules one
  `requestAnimationFrame`. The callback reads the ref, paints,
  and clears the pending flag.

The unmount cleanup cancels a pending frame. Per-effect cleanup
is intentionally NOT used — cancelling on every config tick would
mean fast drag bursts produce zero frames.

### U10 — Keyboard shortcut help

`src/components/settings/SettingsPanel.tsx`: added a "Keyboard
shortcuts" `pg-row` above "Reset preferences." Lists the six
handler-backed shortcuts as a `<dl>` with `<kbd>` chips. Modifier
glyph (`⌘` vs `Ctrl`) is platform-detected the same way
`useAppShortcuts.ts::hasPrimaryModifier` does it, so the displayed
key matches the key the handler listens to.

8 new i18n strings across all four locales:
`settings.shortcuts`, `settings.shortcutsHint`,
`settings.shortcutOpen / shortcutExport / shortcutWorkspace /
shortcutPresets / shortcutOutput / shortcutSettings`.

### Verification

- `cargo test --workspace`: 75 / 75 (unchanged — frontend-only).
- `pnpm exec tsc --noEmit`: clean.
- `pnpm build`: 1665 modules; JS +3.75 kB, CSS +0.08 kB.
- `pnpm check:ui-overflow`: clean at 1280×800 + 1440×900.
- `crates/engine/` untouched → no `pnpm wasm:build` needed.

### Net

3 files changed, +168 lines.

### Recommended Next Step

The most natural continuation is the **precision-position bundle**:
U2 (undo for Custom anchors), U14 (Alt/Shift + arrow nudge), and
U3 (watermark bbox hover handle). Together they finish the
"precise placement" story U1+U4 started. U3 needs the engine to
expose the rendered text bbox to the frontend (it currently only
returns the RGBA buffer), so it's a medium API change rather than
purely interaction logic.

If a smaller bundle is preferred, U2 + U14 alone are pure
interaction work — no engine change. See
`docs/ux-review-and-roadmap.md` §3.F.

Avoid touching `crates/engine/` without a follow-up
`pnpm wasm:build` — native tests will still pass while the editor
preview lies.
