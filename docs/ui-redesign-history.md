# Lumark UI Redesign History

Last updated: 2026-05-18

## Current Visual Status

Active design direction: **Claude Studio (v2)** — light-first off-white
canvas, ink-led primary actions, hairline-divided regions, brand violet
restricted to focus rings only. Pending human visual sign-off.

The earlier Codex UI passes (A.5 → V3) remain in history below as reference
material only. They were not approved and should not be merged.

## Branch And Commit Map

| Attempt | Branch | Commit | Status |
| --- | --- | --- | --- |
| Milestone A baseline | `master` history | `0a2d3af` | Functional baseline |
| Milestone A.5 UI polish checkpoint | `master` / `origin/master` | `53a28a8` | Visually not accepted |
| Milestone A.7 UI system reset | `ui-system-reset-a7` | `ec6a18c` | Visually not accepted |
| UI V2 layout redesign | `ui-v2-layout-redesign` | `0b64d8b` | Visually not accepted |
| UI V3 product flow redesign | `ui-v3-product-flow` | `c7969d5` | Better flow, still visually not accepted |
| Claude Studio v1 (light, hairline) | `ui-v3-product-flow` (working) | _uncommitted_ | Restructured shell + pages |
| Claude Studio v2 (ink-led, calmer) | `ui-v3-product-flow` (working) | _uncommitted_ | Tokens recolored, presets gallery, i18n |
| **Claude Studio v3 (padding fix, dark, 4 langs)** | `ui-v3-product-flow` (working) | _uncommitted_ | Current direction · pending sign-off |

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

## Claude Studio Pass (2026-05-17 → 2026-05-18)

### v1 — Studio calm reset

Codex's V3 product flow was kept (split empty / editor states, full pages
for Presets / Output / Settings). Claude rebuilt the visual system from
scratch:

- New token set in `src/styles/index.css` (warm canvas, single-tier
  shadows, brand violet kept only as accent).
- Edge-to-edge layout — sidebar / main / inspector / actionbar grid with
  hairline dividers instead of floating cards.
- 60–64 px icon-only sidebar rail (was 78–236 px expanding sidebar).
- Inspector consolidated to a single "Visible mark" panel + collapsed
  "Hidden mark · Beta" section (Codex had separate Visible / Hidden /
  Export tabs).
- Empty workbench redesigned as a single calm composition.
- Presets page lost its dense card grid in favour of a gallery list.
- Output and Settings rewritten as full pages with hairline-separated
  workflow steps and a filename preview.
- All UI primitives rebuilt (Button, Input, Select, Slider, Switch,
  Tabs, Badge, Textarea) on the new tokens.
- Removed `src/components/export/ExportPanel.tsx` (now folded into
  `OutputPage`).

### v2 — Ink-led polish + i18n

User feedback after v1: brand violet still felt too loud, sections still
felt card-stacked, preset cards still felt like a data table, and
internal padding on buttons / format cards was tight.

Changes:

- **Brand desaturated.** Primary action surface moved from saturated
  violet to a warm ink near-black (`--color-ink` token); brand violet
  reduced to `240 30% 52%` and confined to focus rings and tiny accents.
- **Padding rebalanced.** Button sizes bumped (`sm h-8 px-3.5`, `md h-9
  px-4`, `lg h-11 px-6`); format cards moved to `p-4` with check-icon
  active state instead of inset border.
- **Inspector lost all card chrome.** Visible mark sections now separate
  by whitespace + soft hairlines only.
- **Presets reworked as gallery list** — single-column rows with chevron,
  preview line, hover-revealed Apply, click-to-expand details.
- **Settings became a preferences pane** with hairline-separated rows,
  segmented theme/language pickers (with proper inter-button gap), and
  a small footer-style About row.
- **Output became a workflow** with Destination → Format → Filename →
  Metadata + a "Ready when Milestone B ships" summary card with a live
  filename preview.
- **Empty state** got a real product cue — larger preview tile with a
  faux `preview.jpg` filename pill and `© draft · 2026` corner watermark.

### Language toggle

Added a lightweight in-house i18n at `src/lib/i18n.ts`:

- New `AppSettings.language: "en" | "zh-TW"`, default auto-detected from
  `navigator.languages` (any `zh-*` falls back to `zh-TW`).
- `useT()` hook exposes a `t(key, vars?)` function backed by two
  dictionaries (`en`, `zh-TW`).
- All visible UI strings replaced with `t()` calls across Sidebar,
  Empty workbench, Workspace, Preview, Inspector, Visible / Invisible
  panels, Action bar, Presets, Output, Settings.
- Token field labels switched from the static `TOKEN_DEFINITIONS.label`
  to `t("token." + field)` so they switch with the UI language.
- Toggle UI lives at Settings → Language (segmented control).
- No external i18n library — keeps bundle small and dependency surface
  zero.

### Verification

- `pnpm build` ✓
- `cargo check` (in `src-tauri`) ✓
- `pnpm check:ui-overflow` ✓ — no horizontal overflow at 1280×800 or
  1440×900 on any panel.

### Known follow-ups

- Editor view with images loaded still needs a real Tauri-window
  screenshot pass; headless can only verify the empty state.
- Translations cover all UI strings but date / number formatting is
  still locale-naive — fine for v0.1.

## v3 — Padding fix, dark contrast, 4-language support

### The root cause we missed in v2

After the v2 polish the user reported buttons (`Browse files`,
`Choose preset`, format cards) still felt cramped, and dark mode had
unreadable text on the primary button. Both turned out to be **the same
bug, plus a contrast oversight**.

The `src/styles/index.css` file had this near the top:

```css
*, *::before, *::after {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}
```

This rule lived **outside any `@layer`**. Tailwind v4 emits all its
utilities inside `@layer utilities`. Per the CSS cascade, *anonymous
(unlayered) rules win against any layered rule regardless of selector
specificity*. So `* { padding: 0 }` was silently overriding every
`.px-7`, `.py-4`, `.px-5`, etc. in the entire app. Buttons looked tight
because they had **zero horizontal padding** — Tailwind generated the
classes, the DOM had the right class names, but the cascade discarded
them.

This was caught by spinning up Chrome CDP and reading the live
`getComputedStyle()` of the Browse button:

```
className: "... h-12 px-7 text-[13.5px] ..."
paddingLeft: "0px"
paddingRight: "0px"
```

Fix: removed the manual reset entirely (Tailwind v4 Preflight already
zeroes margins on body / heading etc. via its own `@layer base`), and
wrapped the remaining `html` / `body` / `#root` rules in
`@layer base { … }`. After the fix the same Browse button reports
`paddingLeft: "24.5px"` — exactly `px-7 = 1.75rem × 14px`.

### Dark mode contrast

Dark mode primary buttons rendered as light-bg + light-text (invisible
text) because both `--color-ink` and `--color-text-on-ink` were defined
as near-white in the `[data-theme="dark"]` block. Fix:

- `--color-text-on-ink: 225 18% 8%` in dark mode (dark text on the now
  light primary button).
- `--color-ink` softened to `40 22% 95%` so the primary action pops
  cleanly on the dark canvas (Linear / Vercel pattern).
- Switch thumb and Slider thumb both use `--color-text-on-ink` /
  `--color-surface` instead of hardcoded `bg-white`, so they have
  guaranteed contrast in both modes.

### Padding rebumped

After the cascade fix exposed the real button sizes, Button sizing was
bumped one more notch for a comfortable, modern feel:

- `sm`: `h-8 px-4` (was px-3.5)
- `md`: `h-9 px-5` (was px-4)
- `lg`: `h-12 px-7` (was h-11 px-6)

Format cards on the Output page moved to `px-5 py-4` (from `px-4 py-3.5`).

### Four languages

The language toggle expanded from 2 to **4 locales**: `en` (English),
`ja` (Japanese), `zh-TW` (Traditional Chinese), `zh-CN` (Simplified
Chinese). Each gets its own dictionary in `src/lib/i18n.ts`. The
`detectLanguage()` helper in `src/lib/store.ts` now maps:

- `ja*` → `ja`
- `zh-TW` / `zh-HK` / `zh-MO` / `zh-Hant*` → `zh-TW`
- any other `zh*` → `zh-CN`
- `en*` → `en`
- fallback → `en`

The Settings → Language picker now shows four pills:
`English / 日本語 / 繁體中文 / 简体中文`.

### Verification

- `pnpm build` ✓
- `cargo check` (in `src-tauri`) ✓
- `pnpm check:ui-overflow` ✓ — no horizontal overflow at 1280×800 or
  1440×900.
- Live Chrome CDP inspection of the Browse button confirms the cascade
  bug is fixed (24.5px padding instead of 0px).
- Light + dark screenshots regenerated under `docs/screenshots/`;
  dark-mode captures under `tmp/` (not committed — for review only).
- Language pill row visually confirmed with all 4 locale labels.
