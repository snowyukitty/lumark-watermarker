# Milestone A.7 UI Audit

Date: 2026-05-17

## What Is Visually Wrong

- The app still reads as a styled web UI inside Tauri rather than a native-feeling desktop tool.
- The visual hierarchy is weak: brand, page title, section title, label, helper text, badge, and metadata often compete at similar weights.
- The sidebar active state is a flat selected row without enough depth, indicator, or product identity.
- The workspace relies on a centered card but still leaves too much unresolved empty space around it.
- The inspector is visually dense: cards, labels, helper text, chips, sliders, and warnings stack without enough rhythm.
- Settings and presets look improved from Milestone A, but they still lack a strict row/card system and desktop-product spacing.
- Coming Soon, Beta, and Milestone labels are too frequent and create noise.
- Some text is too small for repeated desktop use, especially captions, badges, and inspector helper copy.

## Layout Problems Causing Overflow Risk

- The root app layout is flex-based with fixed sidebar and inspector widths, but some center children do not consistently use `min-w-0`.
- Preset cards use dense two-column internals that can squeeze preview text at 1280px.
- Inspector cards use free-form vertical content, so long helper text and warning text can become cramped.
- Taskbar status chips and the disabled export button can collide at smaller widths if all labels remain visible.
- Settings rows place text and select controls side by side without consistent shrink/wrap rules.
- Helper cards in the empty workspace use three columns regardless of available width.

## Raw Or Default-Looking Components

- `Select` is still a browser select, lightly styled.
- Sliders rely on native range styling and need stronger track/value structure.
- Color input in the visible panel looks like a raw browser color control.
- Position grid has improved sizing but still reads as dots rather than a tactile placement surface.
- Badges are overused and too uppercase-heavy.
- Panel cards use the same treatment everywhere, which flattens hierarchy.

## Screens That Need Redesign

- Workspace empty state: needs a stronger private-workbench composition and less accidental dead space.
- Inspector: needs the largest reset, with clear Text, Style, Placement, and Advanced sections.
- Visible watermark panel: needs polished control rows and better field grouping.
- Invisible watermark panel: needs calmer beta framing and clear separation from visible text.
- Export panel: needs a clearer pending export engine state without fake affordance.
- Settings: needs structured settings rows and stronger privacy surface.
- Presets: needs cleaner token editing and calmer, readable preset cards.
- Taskbar: needs compact responsive status/action layout.

## New UI Rules For A.7

- Use a strict desktop frame: sidebar, central workbench, inspector, bottom status/action bar.
- Prefer one dominant surface per zone; use cards only for grouped controls and repeated content.
- Use `min-w-0`, `truncate`, `line-clamp`, `break-words`, and internal `overflow-y-auto` wherever text can shrink.
- Keep labels readable at 12px or above; reserve tiny text for nonessential metadata only.
- Replace repeated uppercase labels with a smaller set of clear headings and restrained eyebrow labels.
- Use fewer badges; make status labels calm and purposeful.
- Keep all controls at least 36px tall where interactive.
- Make disabled states intentional with explanatory copy, not opacity alone.
- Use warm off-white light surfaces and graphite dark surfaces with soft separators.
- Do not add backend behavior, fake export, or real invisible watermarking.

## Viewport QA Checklist

### 1280x800 Light

- Sidebar fits without clipped brand or local-only card.
- Empty workbench card and helper cards fit without vertical clipping.
- Inspector is readable, with internal scroll if content is tall.
- Taskbar status and disabled action fit without text collision.
- No horizontal scrollbar.

### 1280x800 Dark

- Dark surfaces have readable contrast without harsh borders.
- Purple accent is visible but not neon.
- Disabled export remains understandable.
- Inspector helper text remains readable.
- No text overflow in badges, chips, or controls.

### 1440x900 Light

- Workspace feels spacious but intentional.
- Preset and settings pages have clean max-widths and alignment.
- Preview frame has breathing room and metadata does not collide.
- Helper cards do not look stretched.

### 1440x900 Dark

- Zone hierarchy remains clear.
- Elevated surfaces are distinguishable from the app background.
- Focus rings remain visible.
- All navigation pages remain usable without layout jumps.
