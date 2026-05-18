# UI V3 Product Flow Redesign

Date: 2026-05-17

## Why Previous UI Attempts Failed

- A.5, A.7, and UI V2 improved surfaces but preserved one editor layout for every state.
- The empty state still showed the inspector and export taskbar, which made the app feel broken before any image existed.
- The start screen competed with controls that had no useful meaning yet.
- Presets, output, and settings needed to behave as full product pages instead of supporting panels.

## State-Based Layout Rules

- Empty workspace: sidebar plus one full main workbench. No inspector. No taskbar.
- Editor: sidebar/image list, preview canvas, inspector, and bottom action bar.
- Presets: full main page with token fields and preset quick actions.
- Output: full main page with honest disabled export configuration.
- Settings: full main page with cards and setting rows.

## Empty State Design Rules

- Focus only on starting work: browse files or choose a preset.
- Show local-only trust clearly without technical milestone labels.
- Use three short helper cards: surface watermark, hidden mark beta, purpose presets.
- Hide visible watermark controls, position grid, export tabs, and disabled export actions until images exist.

## Editor State Design Rules

- Show the inspector only when images are loaded.
- Keep visible watermark controls in the editor state.
- Keep export actions disabled and honest.
- The inspector may scroll vertically at 1280x800, but it must not create horizontal overflow.

## 1280x800 Strategy

- Compact sidebar rail.
- Empty screen gives nearly all width to the workbench.
- No right inspector or bottom export bar in the empty state.
- Editor uses fixed inspector width and internal scrolling.
- Taskbar appears only when there are images.

## Known Limitations

- Real export remains unimplemented until Milestone B.
- Real invisible watermark processing remains unimplemented until Milestone C.
- The color picker still uses a native color input inside the Lumark field treatment.
- Loaded-image editor screenshots still need human review with real local assets.

## Screenshot QA Status

Created with `pnpm check:ui-overflow` and `LUMARK_SCREENSHOT_SET=ui-v3`:

- `docs/screenshots/ui-v3-empty-1280x800.png`
- `docs/screenshots/ui-v3-empty-1440x900.png`
- `docs/screenshots/ui-v3-presets-1280x800.png`
- `docs/screenshots/ui-v3-settings-1280x800.png`

The automated overflow check also scans key routes at 1280x800 and 1440x900.
