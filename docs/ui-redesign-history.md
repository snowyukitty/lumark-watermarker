# Lumark UI Redesign History

Date: 2026-05-17

## Current Visual Status

The current UI is not visually accepted. It should be treated as a rough functional scaffold, not a final product direction.

The app still feels too cheap, rough, old, and web-scaffold-like inside Tauri. Spacing, hierarchy, product flow, and visual personality are not at the quality bar for Lumark.

Recommendation: do not continue broad UI/product redesign with Codex. Hand the next UI redesign pass to Claude Code / Claude Sonnet.

These UI branches are reference material only. They are not final product direction and should not be merged without human visual approval.

## Branch And Commit Map

| Attempt | Branch | Commit | Status |
| --- | --- | --- | --- |
| Milestone A baseline | `master` history | `0a2d3af` | Functional baseline |
| Milestone A.5 UI polish checkpoint | `master` / `origin/master` | `53a28a8` | Visually not accepted |
| Milestone A.7 UI system reset | `ui-system-reset-a7` | `ec6a18c` | Visually not accepted |
| UI V2 layout redesign | `ui-v2-layout-redesign` | `0b64d8b` | Visually not accepted |
| UI V3 product flow redesign | `ui-v3-product-flow` | `c7969d5` | Better flow, still visually not accepted |

## Attempt Notes

### Milestone A.5 UI Polish

Changed:

- Warm neutral light surfaces and graphite dark surfaces.
- Restyled common controls, sidebar, inspector, workspace, taskbar, presets, export, and settings.
- Added a more intentional empty workspace and local-only messaging.

Why it failed:

- Still looked like a styled starter web app.
- Visual hierarchy remained weak.
- Inspector and controls still felt cramped and generic.
- Product personality was not strong enough.

### Milestone A.7 UI System Reset

Changed:

- Added `docs/ui-audit-a7.md`.
- Moved the app shell toward a stricter desktop grid.
- Improved layout tokens, section cards, scrolling rules, and shrink behavior.
- Reworked sidebar, empty workspace, inspector, and taskbar.

Why it failed:

- It preserved the same basic three-column editor layout.
- The empty state still showed editor controls too prominently.
- Inspector density and panel noise remained high.
- The result still felt like a web UI in a desktop shell.

### UI V2 Layout Redesign

Changed:

- Added `docs/ui-v2-layout-redesign.md`.
- Introduced compact sidebar rail behavior for 1280px widths.
- Added `scripts/check-ui-overflow.mjs`.
- Rebalanced sidebar, workspace, inspector, and taskbar proportions.

Why it failed:

- It improved proportions but kept the wrong product flow.
- Empty state still used an editor-centric mental model.
- Visual quality still did not meet a premium 2026 desktop app bar.
- The layout continued to feel like scaffolded web UI.

### UI V3 Product Flow Redesign

Changed:

- Added `docs/ui-v3-product-flow.md`.
- Split no-image and editor states.
- Removed inspector and taskbar from the empty state.
- Kept presets, output, and settings as full pages.
- Added UI V3 screenshots under `docs/screenshots/`.

Why it still failed:

- The product flow is more correct, but the visual execution remains unacceptable.
- The empty workbench still lacks the emotional quality of a real premium product.
- Sidebar, cards, typography, spacing, and controls still feel rough.
- The app still does not feel like a modern native desktop creator tool.

## Screenshot References

Current screenshot artifacts:

- `docs/screenshots/ui-v3-empty-1280x800.png`
- `docs/screenshots/ui-v3-empty-1440x900.png`
- `docs/screenshots/ui-v3-presets-1280x800.png`
- `docs/screenshots/ui-v3-settings-1280x800.png`

These screenshots are evidence for review and handoff only. They do not represent approved visual direction.

## Recommendation

Claude Code should start from product flow and information architecture, not from another CSS polish pass.

Codex should stop broad visual redesign work for Lumark unless explicitly requested. Codex is better reserved for later engineering work such as Rust export, tests, CI, packaging, and Milestone B implementation after human UI approval.
