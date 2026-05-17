# UI V2 Layout Redesign

Date: 2026-05-17

## Why A.7 Failed Visually

- The shell still spent too much horizontal space on navigation at 1280px.
- The inspector competed with the workspace instead of behaving like a compact tool panel.
- The central workspace had a polished surface but still read as empty space around a small drop card.
- The taskbar used too many status phrases for a narrow desktop width.
- Several labels, chips, and control rows could still collide or feel squeezed at 1280x800.
- The palette leaned warm/beige enough to feel like an admin panel instead of a modern creator tool.

## New Layout Rules

- Treat 1280x800 as the primary viewport.
- Use a compact icon rail sidebar below 1367px, around 78px wide.
- Expand the sidebar only on wider viewports where labels do not steal workspace width.
- Keep the inspector fixed and narrow: about 348px at 1280px, about 376px at wider sizes.
- Let the workspace be the visual hero with a stronger workbench frame and centered drop composition.
- Keep the bottom taskbar at 56px and remove long phrases from narrow layouts.
- Prevent body scroll; only content panels and the inspector may scroll internally.

## 1280x800 Strategy

- Sidebar is icon-only.
- Workspace gets the largest horizontal allocation.
- Inspector uses tighter padding, internal scroll, wrapping chips, and one-column control rows.
- Helper cards become compact and can wrap without forcing horizontal overflow.
- Taskbar labels are short and nonessential text is hidden.

## 1440x900 Strategy

- Sidebar may expand to show Lumark branding and nav labels.
- Workspace keeps the same workbench hierarchy but can breathe more.
- Inspector grows slightly while keeping the same scroll behavior.
- Presets and settings use responsive grids only when the available content width supports them.

## Overflow Rules

- Grid and flex children use `min-w-0` wherever text can shrink.
- Long filenames, nav labels, status labels, and preset text are truncated or line-clamped.
- Helper text wraps inside cards and never sets fixed oversized widths.
- Inspector sections use `overflow-x-hidden` and `overflow-y-auto`.
- Taskbar chips are optional at narrow widths; the disabled action keeps a short label.

## Component Changes

- Buttons, fields, selects, sliders, switches, tabs, badges, and textareas use consistent field tokens.
- Tabs are constrained to the inspector width and hide excess text.
- Position grid is compact, tactile, and sized for the inspector.
- Settings rows use responsive setting-row grids instead of fixed large right columns.
- Preset cards separate visible and hidden snippets with clamped previews.
- A no-dependency overflow checker was added at `scripts/check-ui-overflow.mjs`.
- `pnpm check:ui-overflow` starts Vite, opens Chrome/Edge through CDP, checks key screens at 1280x800 and 1440x900, and can optionally write screenshots with `LUMARK_SCREENSHOT_DIR`.

## Known Limitations

- Visual QA still needs human screenshot review in the real Tauri window.
- Browser automation is handled through Chrome DevTools Protocol instead of Playwright; no heavy dependency was added.
- Real export, real invisible watermarking, EXIF preservation, and Rust processing are still out of scope.

## Human Screenshot Review Required

- 1280x800 light mode
- 1280x800 dark mode
- 1440x900 light mode
- 1440x900 dark mode
- Workspace empty state
- Workspace with loaded images
- Visible, Invisible, and Export inspector tabs
- Presets and Settings pages
