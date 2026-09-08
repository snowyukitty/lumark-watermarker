# Lumark UX Review & Roadmap

> Historical roadmap. For current behavior and acceptance, read the
> [Batch Confidence checkpoint](session-2026-09-08-batch-confidence.md).
> Many candidates below subsequently shipped; their original priority
> and "next" labels are retained as historical context only.

Date: 2026-05-18
Audit only. No code changes were made in this pass.

Two recent real-Tauri-window screenshots prompted this review:

1. Editor with one PNG loaded — the central preview canvas works
   correctly, but the **left image strip thumbnail is visually too
   dominant** and the filename gets cut mid-word.
2. Presets page — the layout is clean but **almost nothing teaches the
   user what each preset does, what categories mean, or how tokens
   actually behave**. New users land here with no path to confidence.

This document captures what we found, what comparable open-source and
desktop watermark tools do better, and a prioritized roadmap so the
next engineering sprint has clear direction.

---

## 1. Findings from the real Tauri window

### 1.1 Image strip thumbnail is too large

**Symptom (from screenshot 1):**

The left image strip is ~208 px wide. A single thumbnail tile fills
nearly the entire visible scroll area. The yellow character image
appears to extend past where it should, and the filename
`ChatGPT Image May 17, 2026, 09_17_31 AM.png` truncates at
`...09_1...` — losing both the time-of-day suffix and the extension.

**Why it happens:**

`src/components/editor/Workspace.tsx` and the `.thumb-tile` CSS in
`src/styles/index.css` render a 4:3 card-style thumb at 100% strip
width:

```css
.thumb-tile {
  aspect-ratio: 4 / 3;
  width: 100%;
  ...
}
```

At a 208 px strip, that yields a ~180 × 135 px tile — fine for one
or two images, but the tile + filename block ends up ~200 px tall.
After 4 images you're already scrolling. The list reads as "a gallery
of giant cards", not "a quick switcher for the editor".

The character also looks "cut" because `object-cover` crops the long
edges of a 1254×1254 square image when forced into a 4:3 box. The
user's reading is "the image is too big, it's not fully shown" — which
is exactly what `object-cover` does by design.

**Two compounding issues:**

- The tile is too large for a quick switcher.
- `object-cover` hides parts of every image. For a watermarking tool
  where the user needs to identify *which* photo is which, that
  matters.

### 1.2 Presets page lacks teaching

**Symptom (from screenshot 2):**

The Presets page shows:

- A two-sentence intro.
- A token input row (Purpose / Platform / Name / Handle / ID / Date).
- Five categories, each preset is a single row: chevron · name · the
  first line of the rendered visible template (e.g. `僅供 {purpose}
  使用`).

**What's missing:**

- **What is a "preset"?** Nothing explains the model: a preset is a
  named pair of templates (visible + hidden) plus default style.
- **What is a "token"?** Tokens appear as raw `{purpose}` in the
  preview when the user hasn't filled them in. There is no
  explanation of *how* a token gets substituted, *when* it gets
  substituted, or *what happens* if a required token is empty.
- **What does each category mean?** "Verification / Protection /
  Social / Custom" appear as headings with no description.
- **What does Apply actually do?** It silently updates the visible
  watermark text and the hidden mark text in the workspace. No
  feedback beyond a brief "Applied" pill. The user has no idea where
  to look for the result if they're still on the Presets page.
- **What does each preset produce?** The expanded preview is text-only.
  The user has to switch to the workspace, find an image, switch
  categories, click apply, switch back, look at the canvas… to see
  what the preset *looks like*.
- **No example image.** Comparable tools always show a sample
  watermark applied to a generic image for each preset/style.

### 1.3 Other gaps spotted in passing

- **Filename truncation everywhere.** The strip filename cuts mid-word
  with a hard ellipsis. Could be a two-line clamp + size below, or
  tooltip-on-hover with full name.
- **Inspector has no "what this does" copy.** Visible mark sections
  are labelled (Text / Style / Placement) but offer no guidance on
  recommended ranges (e.g. opacity 25–40% is the polite range, font
  size depends on image dimensions).
- **No drag-to-position in the canvas.** The 9-grid + margin slider is
  precise but indirect. Most tools let the user grab the watermark
  and drop it where it should sit.
- **No image watermark.** Only text. The brief is text-first, but
  identity verification and portfolio protection users routinely want
  a logo/signature PNG overlay.
- **No tile/repeat mode.** Diagonal repeated watermark is the most
  common "anti-screenshot" pattern for sensitive documents — exactly
  the verification use case our presets target.
- **Rotation is preview-only.** Already documented honestly, but it's
  surprising for users who set a -25° tilt and find the export
  upright. A "Preview-only" badge next to the slider would help.
- **No keyboard shortcuts.** Cmd+O / Cmd+E / Cmd+1..4 for the four
  sidebar pages are zero-cost to implement and define a real desktop
  app.
- **No "recent files".** Closing and reopening Lumark forgets every
  loaded image. The store has the data shape; persisting to disk +
  showing 8 thumbnails on the empty state would be a big win.

---

## 2. Competitive analysis — what good watermark tools do

We surveyed eight tools across desktop, web, mobile, and CLI:

| Tool | License | Best at |
|---|---|---|
| **PhotoBulk** | Commercial (Mac App Store) | Drag-and-drop bulk, live preview that updates per-thumbnail, polished native UI |
| **uMark** | Commercial cross-platform | Template gallery with real previews, drag-to-position, profile save/load |
| **Visual Watermark** | Commercial web + desktop | Real preview thumbnails per template, tile/diagonal patterns, slick onboarding |
| **iWatermark+** | Commercial cross-platform | Multi-watermark stacking (logo + text), QR codes, signature mode |
| **ImageMagick** `composite` | Apache 2.0 | Pure-CLI watermarking with `-gravity NorthWest…SouthEast` (mirrors our 9-grid), `-tile`, EXIF, every format |
| **digiKam** | GPL | Batch queue with metadata-aware filenames, drag-position, font browser, multi-image overlay |
| **darktable** | GPL | Lua-scriptable watermark module, vector SVG overlays, per-export profile |
| **watermark-image** crate (Rust) | MIT | Pure-Rust composite with PNG overlay support — useful reference for our Milestone B+ direction |

### 2.1 Cross-cutting patterns we should adopt

1. **Real preview thumbnails on the Presets gallery.** Every commercial
   tool renders each preset onto a small generic sample image (often
   a 200×140 placeholder) so the user can browse styles visually
   before reading any text. This is the single biggest learning gap
   in our Presets page.

2. **Drag-to-position on the canvas.** uMark, PhotoBulk, Visual
   Watermark, digiKam — all of them. The 9-grid stays as a snap
   target. Margin becomes a fine-tune after the user has dragged.

3. **Image watermark (PNG/SVG logo).** Especially important for the
   "Portfolio Protection" preset, which currently outputs `© {name}
   2026` text. Real portfolio protection is a logo, not a copyright
   line.

4. **Tile / repeat / diagonal mode.** ImageMagick's `-tile` and
   Watermarkly's "diagonal repeated text" feature. This is the
   strongest "anti-screenshot" pattern for the ID Verification preset.

5. **Live thumbnail updates.** PhotoBulk re-renders every thumbnail in
   the strip whenever the user edits the watermark, so the user can
   spot-check the result on every image without clicking through them.
   We already have a Rust render pipeline; doing this in batch on a
   background thread is feasible.

6. **Per-image overrides.** uMark and digiKam let the user adjust the
   watermark per image when the batch defaults don't fit (e.g. a
   landscape needs bottom-right placement, a portrait needs
   bottom-center). Our model already keeps `visibleConfig` global —
   we'd need a per-image override map.

7. **Watermark profiles / save & load JSON.** All commercial tools.
   Power users build a profile per client / per project and reload it
   for every shoot.

8. **EXIF-aware naming and rotation.** digiKam's killer feature: name
   files after `{date_taken}`, auto-rotate by EXIF orientation. We
   already have the `{date}` token; adding `{date_taken}` and
   `{camera}` would land cleanly once Milestone B+ EXIF work happens.

9. **Drag a folder onto the empty state to recursively scan.** All
   batch tools. We already accept drag-drop of files; folder
   recursion is a one-liner in `useImageImport`.

10. **CLI mode.** ImageMagick is the gold standard. Lumark already has
    the engine layered cleanly enough that a `lumark watermark
    --input X --preset Y --out Z` CLI is a thin wrapper around
    `engine::visible::render` + `engine::export::encode_to_path`.

### 2.2 What we already do as well or better

- **Local-first / no cloud / no login** — better than every commercial
  tool except darktable and digiKam.
- **Honest disabled states** — PhotoBulk and iWatermark+ both have
  features in their UI that silently no-op; Lumark refuses to fake
  success.
- **Restraint of visual chrome** — none of the surveyed tools match
  Claude Studio v3's quiet, ink-led visual language. Most are
  noisy / commercial-feeling. This is a real differentiator.
- **CJK support out of the box** (once the Noto Sans TC font is
  dropped in). ImageMagick needs `--enable-freetype` and a font path;
  most commercial tools default to a Latin-only font and require
  digging through settings.

---

## 3. Prioritized roadmap

Numbered by sprint, not by ticket — each item is sized so an engineer
can pick it up cold.

### 3.A — Next sprint (B.3+, "make-it-feel-finished")

**A1. Compact thumbnail strip (P0). — ✅ Shipped in B.3a/b.**
The 4:3 cover-cropped card was replaced with a 48×48 `object-contain`
row + 2-line filename clamp + `title` tooltip in
`src/components/editor/Workspace.tsx`. Reads as a quick switcher
rather than a gallery of cards.

**A2. Presets page documentation pass (P0). — ✅ Shipped in B.5
(2026-05-19).** Added a "How presets work" 3-step ordered list,
a token explainer above the token-values grid, and a one-line
description under each category header in `PresetList.tsx`, with
parallel copy in en / ja / zh-TW / zh-CN. Apply now auto-navigates
to the Workspace after a brief "Applied" pill flash.

**A3. Real preset preview thumbnails (P0). — ✅ Shipped in B.6
(2026-05-19).** New `render_preset_preview` Tauri command
(`commands/preset_previews.rs`) renders each preset onto a
deterministic 1000×667 warm-to-cool gradient sample via the existing
`engine::visible::render`, cached at
`$APPCACHE/com.lumark.desktop/preset-previews/<hash>.jpg`. Cache key
includes a `SAMPLE_VERSION` constant so changing the sample design
invalidates everything. `PresetList.tsx` shows an 88×48 chip per row
with loading / ready / "Preview unavailable" states and re-renders
on debounced token changes. Noto Sans TC TC subset (~ 5.7 MB) was
bundled at the same time so CJK presets show out of the box.

**A4. Filename clamp + tooltip (P1). — ✅ Done in Workspace; pending
audit elsewhere.** `Workspace.tsx` already 2-line clamps with full
name in `title`. Output result list and any other filename surface
should be confirmed before this item is fully closed.

**A5. "Preview-only" badge next to Rotation slider (P1). — Obsolete.**
B.3b made rotation real in the export (`rotate_about_center` +
buffer composite in `engine/visible.rs::render`). The CSS preview
and the Rust export now match. A "preview-only" badge would
mislead users.

**A6. Keyboard shortcuts (P1). — ✅ Shipped in RC1.**
Cmd/Ctrl+O = Browse, Cmd/Ctrl+E = Export (when eligible),
Cmd/Ctrl+1/2/3/4 = sidebar panels, Cmd/Ctrl+, = Settings. Shortcuts
are documented in `docs/usage-guide.md` and ignored while the user is
typing in form controls.

### 3.B — Sprint after (B.4 / C-runway)

**B1. Drag-to-position watermark in the canvas (P1). — ✅ Shipped
in B.9 (2026-05-20).** Engine gained a new
`WatermarkPosition::Custom { x, y }` variant (fractional image
coordinates of the text BLOCK CENTRE; margin ignored). Frontend
uses pointer-capture on the canvas to update the anchor live —
no snap, no hit-test, the pointer position becomes the watermark
centre. Clicking any 9-grid cell snaps back to that preset. Works
in both preview and export because the engine is the single
render path. Backwards compatible with existing persisted configs
via serde tagging (grid anchors stay kebab-case strings; Custom
serializes as `{ "custom": { "x": …, "y": … } }`).

**B2. Recent files in the empty state (P1).**
Persist the last ~20 loaded paths in a JSON next to settings (LocalApp
data). Render up to 8 thumbnails on the empty workbench. Click to
re-open. Tauri's `app_data_dir` already in scope.

**B3. Watermark profiles save/load — SHIPPED (2026-05-27).**
Two Tauri commands (`save_profile`, `load_profile`) serialize
`WatermarkProfile` (visible + image + invisible config + token
values) as `.lumark` JSON files. Save/Load icon buttons in the
Inspector header. OS native save/open dialogs with `.lumark`
filter. Success/error toasts. i18n across all 4 locales.

**B4. Folder drag = recursive scan (P2).**
Currently we drop *files*. Drop a folder and walk it for supported
extensions. Frontend changes only; the existing `load_images`
handles the rest.

**B5. Live thumbnail re-render — SHIPPED (2026-05-27).**
`WatermarkedThumb` component renders each strip thumbnail through
the WASM engine (debounced 350ms, 160px render edge, source
buffer cached per path). Falls back to plain `<img>` when no
watermark is configured or engine isn't ready. Per-image overrides
are reflected in thumbnails.

### 3.C — After Milestone C (and the EXIF / WebP work)

**C1. Image watermark (PNG / SVG logo) — SHIPPED (2026-05-27).**
Implemented as `ImageWatermarkConfig` + `image_overlay.rs` engine
module. GUI panel in Inspector + CLI via `lumark-cli` crate.
Supports opacity, scale, 9-grid positioning, proportional scaling.

**C2. Tile / repeat mode — SHIPPED (2026-05-27).**
Engine `TileConfig` on `VisibleConfig` with `#[serde(default)]`
for backwards compat. When enabled, the text stamp (with rotation)
is tiled in a centred grid across the entire image at configurable
spacing. Position and margin are ignored. GUI: switch + spacing
slider in the Inspector. i18n across all 4 locales.

**C3. Multi-watermark stack (P2).**
Logo + text + tile all at once. Requires a list-of-watermarks
abstraction in `VisibleConfig`. Major refactor; only worth it after
C1 + C2 ship. Note: logo + text already stack (image overlay
composites before text); C3 is about multiple independent text
layers.

**C4. Per-image overrides — SHIPPED (2026-05-27).**
Toggle in Inspector header switches between Global and Per-image
mode. Transient `imageOverrides: Record<string, Partial<VisibleConfig>>`
in the store. Preview, thumbnails, and export all merge
`{ ...globalConfig, ...override }` per image. Dot indicator on
overridden thumbnail tiles. i18n across all 4 locales.

**C5. CLI mode — SHIPPED (2026-05-27).**
`lumark-cli` crate (`crates/cli`). Supports `--overlay` (image
watermark) and `--text` (visible text) with full positioning,
scale, opacity, format options. `cargo run -p lumark-cli -- --help`.

**C6. EXIF-aware filename tokens (P2, after EXIF work).**
`{date_taken}`, `{camera}`, `{lens}`. Requires reading EXIF in
Rust (`kamadak-exif` crate). Naturally drops in once Milestone B's
EXIF preservation is implemented.

### 3.B+ — Other items shipped in B.9 (2026-05-20)

These were not previously enumerated as P-pinned items in this
roadmap but landed alongside B1 in the same bundle:

- **Collapsible thumbnail strip.** Chevron toggle in the
  Workspace header collapses the left rail to ~52 px (thumbnails
  only); persisted across sessions via Zustand `persist`.
- **Text stroke / outline.** Independent `strokeWidth` (0–8 at
  REFERENCE_EDGE=1000), `strokeColor`, `strokeOpacity` on
  `VisibleConfig`. Engine renders the outline as a multi-offset
  draw on its own layer composited under the fill, so the user's
  chosen fill opacity stays exact. Tests cover stroke widening
  the painted footprint and the stroke colour appearing in
  output.
- **Curated palette swatches.** 16 cells (6 watermark neutrals +
  10 Tailwind 500 accents) inline under both fill and stroke
  colour pickers.
- **Inline output-folder picker on the action bar** when the
  only thing blocking export is a missing folder — no detour
  through the Output page.
- **Default theme = dark.** First-launch only; existing
  persisted prefs untouched.
- **Author / publisher metadata = `snowy_smile`** across
  `tauri.conf.json` (publisher + copyright), `src-tauri/Cargo.toml`
  authors, `package.json` author, and the Settings page footer.

Plus build automation:

- **`pnpm build:exe`** — local one-shot that runs `wasm:build`,
  `tauri build --bundles nsis`, then prints the installer's
  absolute path and SHA-256.
- **`.github/workflows/windows-snapshot.yml`** — per-push CI
  build on `ui-v3-product-flow`. Runs the same validation gate
  the release workflow does, uploads
  `lumark-windows-snapshot-<short-sha>` artifact (14-day
  retention). Skippable via `[skip-build]` in the head commit
  message.

### 3.E — Shipped in B.10 / B.10.1 (2026-05-21)

Two commits — `cf6befe` (B.10 honest cleanup) and `449c018`
(B.10.1 preview drag + shortcuts).

**B.10 — honest cleanup pass.** Closed the bug bundle surfaced by
the full-repo audit and finished the half-committed PNG-force
removal.

- Toast: error icon used the undefined `--color-warning` (always
  fell back to a hard-coded red). Now uses `--color-danger`.
  Focus rings referenced the undefined `--color-focus`; aligned to
  `var(--ring-focus)`.
- `AppErrorBoundary`: hard-coded the persist key. Now imports
  `STORE_KEY` so "Reset preferences and reload" stays honest if
  the key ever bumps.
- Workspace row: the `<span role=button>` remove affordance was
  nested inside the row `<button>` (invalid HTML, broke keyboard
  + SR). Restructured as siblings on a `group relative` `<li>`,
  with `focus-visible:opacity-100` so keyboard reach works.
- `clearImages`: added confirm when `images.length > 0` and
  disabled state when empty (mirrors settings-reset pattern). New
  i18n key `workspace.clearConfirm`.
- `load_images`: failed paths used to disappear silently. Now
  returns `{ items, skipped }`; `useImageImport` toasts a summary
  via `toast.loadSkippedOne` / `toast.loadSkippedMany`.
  `useAppShortcuts` was refactored to delegate to
  `useImageImport.openFiles` so Cmd+O picks up the same toast.
- PNG-force cleanup finished: dead `effectiveFormat` rename in
  `OutputPage.tsx`, 12 dead i18n strings (`action.pngForced`,
  `hidden.pngForcedTitle`, `hidden.pngForcedBody` × 4 locales).
- Dead-code purge: `Tabs.tsx` + `Badge.tsx` deleted (never
  imported); `inspectorTab` / `InspectorTab` / `HiddenMarkExtractResult`
  removed; `applyVisibleWatermark`, `renderLivePreview`,
  `embed`/`extractInvisibleWatermark`, `generatePreview` removed
  from `tauri.ts`; Tauri `visible_watermark.rs` + `live_preview.rs`
  files deleted (`ProcessingResult` moved into `batch.rs`),
  `invoke_handler!` + `commands/mod.rs` collapsed accordingly.

**B.10.1 — preview drag + shortcut help.**

- **U1: drag threshold.** `PreviewCanvas` pointer state machine
  (`idle` / `pending` / `active`) requires pointermove to cross
  `DRAG_THRESHOLD_PX = 8` before the first watermark write.
  Casual inspection clicks are no-ops. Squared-distance compare.
- **U4: rAF coalesce.** `useLayoutEffect` writes latest inputs to
  a ref and schedules one `requestAnimationFrame` if none pending.
  Fast drag bursts collapse to the screen's refresh rate; the
  callback always reads the freshest inputs at fire time.
- **U10: shortcut help.** New Settings row lists six
  handler-backed shortcuts as `<dl>` with `<kbd>` chips, with
  platform-aware modifier glyph (`⌘` vs `Ctrl`). 8 new i18n
  strings.

Validation across both commits: `cargo test --workspace`:
**75 / 75** (was 83; -8 = the `live_preview` cache-key tests
that went with the deleted file). `pnpm build`,
`pnpm check:ui-overflow`, `pnpm qa:image`: clean.

### 3.G — Shipped in B.11 (2026-05-24)

**B.11 — UI elegance pass.** Pure CSS/component polish focused on
motion, depth, and micro-interactions. No engine changes. No
architecture changes. All animations honour `prefers-reduced-motion`.

- **Motion tokens**: added `--t-spring`, `--t-ease-out`, `--t-bounce`
  to the design token set for richer interaction curves.
- **Sidebar rail**: active indicator slides in with a spring animation
  (`rail-indicator-in`). Press feedback (scale 0.92). Tooltip now
  animates in with a pop effect (opacity + translateX + scale) instead
  of instant `display: block`.
- **Brand mark**: subtle hover scale (1.08) + ink shadow glow.
  Stronger specular gradient on the aperture (`0.06` → `0.10`).
- **Button press feedback**: all buttons scale to 0.97 on `:active`
  with instant transition. Primary variant gains a hover shadow lift.
  Disabled state suppresses scale.
- **Page transitions**: Presets, Output, Settings panels animate in
  with `anim-page-enter` (opacity + translateY). Inspector uses
  `anim-scale-in`. Empty workbench uses the new `anim-slide-up`
  (smoother spring-based entrance).
- **Canvas preview**: upgraded shadow from `depth-3` token to a
  richer layered shadow (`8px/30px + 2px/8px`). Entrance animation
  now includes a subtle scale-from-0.985 for more presence. Rounded
  to `--r-5` for softer framing.
- **Position grid**: cells scale on hover (1.08) and press (0.94).
  Active cell gets an ink box-shadow. Dot uses the bounce easing for
  a satisfying snap. Scale bumped to 1.6.
- **Thumbnail strip**: hover adds a 2px rightward nudge (translateX).
  Active state uses `depth-2` (was `depth-1`) for more lift.
- **Glass panels**: new `.glass-panel` utility provides backdrop-blur
  (12px) + partial opacity. Applied to Inspector and TaskBar for a
  layered, modern depth feel. Dark-mode opacity tuned to 0.78.
- **Toast cards**: upgraded to `backdrop-blur-[12px]` with 0.92
  surface opacity and `--r-4` radius for softer, floatier appearance.
- **Slider thumb**: hover adds a 4px ink-ring glow. Active scale
  tightened to 0.9. Scale up bumped to 1.15.
- **Switch**: hover adds a faint ink-ring pulse (3px). Thumb
  transition uses spring easing for a bouncy snap.
- **New animation classes**: `anim-slide-up`, `anim-page-enter`,
  `anim-scale-in`, `tip-pop`, `rail-indicator-in`.
- **Reduced-motion**: all new animations suppressed. Transform-based
  interactions (rail press, grid scale, thumb nudge, brand hover)
  also disabled.

Validation: `pnpm build`: clean. `cargo test --workspace`: 75/75.
`pnpm check:ui-overflow`: no overflow at 1280×800 or 1440×900.

### 3.H — Shipped in B.12 (2026-05-24)

**B.12 — license compliance + cache management + folder drag-to-import.**
Three features from Bundle 2, all shipped together. No engine changes.

- **U13 — OSS licenses page.** New "Open-source licenses" section in
  Settings with the full SIL OFL v1.1 text for the bundled Noto Sans
  TC font. Collapsible with a show/hide toggle. SIL OFL compliance
  is satisfied — the license text is accessible in the UI. i18n
  strings in all 4 locales.
- **U9 — Cache management.** New "Cache" section in Settings. Shows
  the number of cached files and total size (thumbnails, previews,
  preset-previews). Two buttons: "Open folder" reveals `$APPCACHE`
  in the OS file manager (reuses `reveal_in_os`); "Clear cache"
  deletes all files in the three cache subdirectories with a
  confirmation prompt and a success toast showing freed space.
  New Tauri commands: `cache_info` and `clear_cache` in
  `commands/cache.rs`.
- **U7 — Folder drag-to-import.** Dropping a directory on the empty
  workbench (or anywhere when the workspace is active) now
  recursively walks it for supported image extensions
  (png/jpg/jpeg/webp). The expansion happens on the Rust side in
  `load_images` via `expand_paths` + `walk_directory`. The frontend
  `useImageImport` no longer filters by extension on drop —
  directories and unsupported files are handled cleanly by the Rust
  command (directories get expanded; unsupported files get reported
  in `skipped`). Empty workbench drag hint updated to mention
  folders.

Validation: `pnpm build`: clean. `cargo test --workspace`: 75/75.
`pnpm check:ui-overflow`: no overflow at 1280×800 or 1440×900.

### 3.I — Shipped in B.13 (2026-05-24)

**B.13 — precision placement + eyedropper.**

- **U2 — Undo for Custom anchor.** Ring buffer (last 8 positions) in
  `PreviewCanvas`. `Cmd/Ctrl+Z` pops the last position when the
  watermark is in Custom mode. Push happens before each drag commit
  and each keyboard nudge. Pure frontend; ~30 lines.
- **U14 — Keyboard nudge.** `Alt+Arrow` moves the Custom anchor by
  0.5% of the image; `Shift+Alt+Arrow` moves by 3%. Only fires when
  position is Custom. Ignored in form fields.
- **U5 — Eyedropper.** Chromium `EyeDropper` API (available in
  WebView2 ≥ 95). Small pipette button next to both fill and stroke
  color fields. Feature-detected; hidden on browsers without support.

Validation: `pnpm build`: clean. `pnpm check:ui-overflow`: clean.

### 3.J — Shipped: Milestone C LSB Steganography (2026-05-27)

**Milestone C — invisible watermark embed + extract.** Full LSB
steganography pipeline:

- **Engine:** `crates/engine/src/steganography.rs` with `lsb_embed`,
  `lsb_extract`, `lsb_capacity`. Magic header `LMSG`, 4-byte
  big-endian length, sequential R/G/B LSB scan (3 bits/pixel, alpha
  skipped). 7 unit tests: ASCII roundtrip, Unicode roundtrip, no
  message detection, capacity overflow, PNG roundtrip survival,
  JPEG destruction documentation, capacity calculation.
- **Batch pipeline:** `process_batch` accepts `invisibleConfig`. When
  embed mode is active with non-empty text, `lsb_embed` runs after
  text render, and output format is forced to PNG (LSB is destroyed
  by lossy encoding).
- **Extract command:** `extract_hidden_mark` Tauri command in
  `commands/extract.rs`. Opens an image, calls `lsb_extract`,
  returns the text or a clear error.
- **Frontend:** `InvisibleWatermarkPanel` rewritten from stub to real
  UI. Embed mode: text input + capacity indicator + PNG-only notice.
  Extract mode: file picker + extract button + result display with
  clear error states. `useExport` passes `invisibleConfig` through
  the batch call; eligibility check updated to accept hidden-mark-only
  exports.
- **i18n:** All "Beta / Milestone C" strings replaced with real LSB
  descriptions across en / ja / zh-TW / zh-CN. New keys:
  `hidden.metaLsb`, `hidden.pngNotice`, `hidden.extractChoose`,
  `hidden.extractButton`, `hidden.extractResult`, `hidden.extractEmpty`,
  `hidden.extractError`, `hidden.capacity`.
- **Output page:** `hiddenMarkNote` now shows "output will be saved as
  PNG to preserve LSB data" when hidden mark embed is active.

Validation: `cargo test --workspace`: **89/89** (was 82; +7
steganography). `pnpm build`: clean. `pnpm wasm:build`: clean.
`pnpm qa:image`: clean.

### 3.F — Next bundle candidates (no sprint pin, sized to pick cold)

Numbered for cross-referencing with the audit (`B*` are real-bug
items, `U*` are UX items). Items shipped in B.10 / B.10.1 are
listed under 3.E.

**Bundle 1 — precision placement (recommended next).** Finishes
the "drag-to-position" story that U1 + U4 started. Each item is
small but they belong together — pick all three or U2 + U14 only
if appetite is low.

- **U2 — Undo for Custom anchor.** Currently dragging the
  watermark to a new spot is destructive: the previous anchor is
  gone. Maintain a small in-memory ring buffer of the last ~5
  positions; map `Cmd/Ctrl + Z` (skipping form-field targets like
  the existing shortcut handler does) to step back one position.
  All state in the frontend; no engine change. Estimated 60-100
  lines in `PreviewCanvas.tsx` + a small ref/reducer.
- **U14 — Keyboard nudge for Custom anchor.** Alt + arrow = 1
  fractional px (i.e. `1 / image_short_edge`), Shift + arrow = 10.
  Only fires when `position.kind === "custom"`. Adds discoverable
  precision after a coarse drag. Pure interaction; ~30 lines.
- **U3 — Watermark hover handle.** Show a faint dashed outline +
  4-corner handles when the canvas is hovered, with `cursor:move`
  only inside the watermark bbox. This is the medium-sized item
  in the bundle: it needs the engine to expose the rendered text
  bbox (current return is just RGBA bytes). Options:
  1. Have `render_watermark` return a `{ rgba, bbox }` instead
     of just `rgba`. Bbox is the pre-rotation upright text rect
     translated by the position; the engine already computes this
     internally in `visible::render`.
  2. Add a separate `compute_watermark_bbox` WASM export that
     returns just `{ x, y, w, h }` without doing the paint. Useful
     so the frontend can compute hover-cursor regions without
     waiting for the next render.
  Pick (2) — it's the cheaper path for an interaction-only
  feature and doesn't pay the RGBA copy cost. **Requires
  `pnpm wasm:build` after the engine edit.** See the build trap
  in `docs/wysiwyg-contract.md`.

**Bundle 2 — license + cache hygiene.** Lower-risk, ships in one
PR with no engine work. Good if Bundle 1 is too involved or if
the focus is shipping the v0.1 installer.

- **U13 — OSS licenses page.** Required for SIL OFL 1.1 compliance
  (Noto Sans TC). `src-tauri/resources/fonts/OFL.txt` is already
  bundled but no UI surfaces it. Add a small "About / Licenses"
  block to `SettingsPanel.tsx`. Read the bundled file via a tiny
  Tauri command (`read_bundled_text`?) or — simpler — inline the
  text into a TS module at build time. Inline is the right call
  because the file is < 6 KB and never changes between releases.
- **U9 — Open / clear cache folder.** Two buttons in Settings: one
  reveals `app_cache_dir()` in the OS file manager via the
  existing `reveal_in_os`, the other walks the four cache
  subfolders (`thumbnails`, `previews`, `live-previews`,
  `preset-previews`) and deletes the contents. Surfaces the
  growing cache footprint and gives users an out.
- **U7 — Folder drag-to-import.** Drop a folder on the empty
  workbench → recursively scan for supported extensions. The
  existing `load_images` and `useImageImport` need a small change
  to walk the drop payload's directories. Tauri's
  `onDragDropEvent` already gives full paths, including folders.
  Update the `empty.dragHint` copy to match.

**Bundle 3 — color picker polish.** Pure-frontend, isolated.

- **U5 — Eyedropper from the canvas.** Chromium ≥ 95 ships
  `window.EyeDropper`. Add a small icon button next to the swatch
  palette in `VisibleWatermarkPanel.tsx`; on click, call
  `new EyeDropper().open()`, write the returned hex into
  `setConfig({ color })`. Three new i18n strings.
- **Recent colors memory.** Track the last 4 user-typed hexes in
  the persisted store (`visibleConfig.recentColors: string[]`) and
  render them as a smaller second row of swatches. Bumps the
  persist version cleanly via the existing
  `mergePersistedState` sanitizer pattern.

**Out of the next bundle (deliberate park).**

- **U6 (recent colors only)** — folded into Bundle 3.
- **U8 — file-size estimate — SHIPPED (2026-05-27).** Honest
  dry-run encoding via `encode_to_memory_size`. Shows "Estimated
  ~X per image" on the Output page, debounced on format/quality
  changes.
- **U11 — Rotation snap at 15° with Shift — SHIPPED (2026-05-27).**
  `shiftSnap` prop on Slider; wired to rotation at 15° increments.
- **U12 — Font size min 8 — SHIPPED (2026-05-27).** Slider min
  lowered from 12 to 8.
- **U15 — Strip virtualization — SHIPPED (2026-05-27).**
  `VirtualRow` wrapper uses IntersectionObserver with 200px root
  margin. Rows outside the scroll viewport render as a fixed-height
  placeholder; once visible, they mount permanently (no re-hide on
  scroll-away, avoiding flash on fast scroll).
- **U16 — Save current watermark as preset — SHIPPED (2026-05-27).**
  "Save as preset" section on Presets page with name input. Creates
  custom preset from current text + style + hidden text.

### 3.D — Quality-of-life backlog (no sprint pin)

- ~~Inter-Bold drop-in: single startup snapshot~~ — SHIPPED
  (2026-05-27). `BoldFontCache` reads the optional bold once at
  Tauri startup and stores validated bytes in managed state. Both
  native export and WASM preview read from the same cache.
- ~~Color picker eyedropper from the preview canvas~~ — SHIPPED
  (2026-05-27). Crosshair button next to fill/stroke color fields
  activates canvas pipette mode. Click on the canvas to sample a
  pixel; cursor switches to crosshair while active.
- ~~"Golden ratio" snap targets~~ — SHIPPED (2026-05-27). During
  drag-to-position, the watermark snaps to golden-ratio (φ ≈ 0.382,
  0.618) and rule-of-thirds (0.333, 0.667) guide lines when within
  1.8% proximity. Blue dashed guide lines appear on the overlay
  canvas while snapped. Cleared on pointer release.
- Snap-to-corner of detected text/face areas — deferred to v0.2.
  Requires a CV pipeline (face/text detection) not in scope for v0.1.
- ~~Multi-select in the thumbnail strip~~ — SHIPPED (2026-05-27).
  Ctrl/Cmd+click toggles selection; export processes only the
  selected subset when non-empty.
- ~~Filename token preview on the Output page~~ — already present
  via `previewName()`. Live preview updates on every rule/format
  change. Preset token substitution in filenames deferred until the
  filename rule model supports dynamic tokens.
- ~~Export a watermarked PDF~~ — SHIPPED (2026-05-27). PDF is a
  first-class output format alongside PNG/JPG/WebP. Embeds the
  watermarked image as JPEG inside minimal PDF syntax — no
  third-party dependency. Quality slider controls the embedded
  JPEG compression.
- Live preview of font-weight changes — deferred to v0.2. Requires
  a font library that supports variation axes (ab_glyph cannot set
  the wght axis on Inter Variable). Not fakeable without misleading
  the user.

---

## 4. Open questions (all resolved)

1. **Image watermark before Milestone C?** → Yes. C1 shipped
   (2026-05-27) as `ImageWatermarkConfig` + `image_overlay.rs`.

2. **Per-image overrides vs single global config?** → Opt-in
   per-image. C4 shipped (2026-05-27) with a Global / Per-image
   toggle in the Inspector.

3. **CLI mode priority?** → Shipped. C5 as `lumark-cli` crate
   (2026-05-27).

4. **Where do we draw the line vs becoming "Lightroom Lite"?**
   Drag-to-position + image watermark + tile + per-image overrides
   is most of what Lightroom's Watermark Editor does. Lumark could
   be (a) a focused, opinionated watermark tool that stays small,
   or (b) a Lightroom-Lite that grows steadily. The product brief
   suggests (a). Worth confirming.

---

## 5. What this review does **not** propose

- Adding cloud upload. Out of scope, against product rules.
- Adding accounts / telemetry / analytics. Same.
- Storing full-resolution base64 in Zustand. Same.
- Starting Milestone C (invisible watermark) work. Same.
- Faking any feature. Same.

All proposals above are local, honest, and reversible.

---

## 6. Pointers

- `docs/handoff-to-codex.md` — the canonical engineering handoff.
- `docs/ui-redesign-history.md` — Claude Studio v1 → v3 history.
- `docs/manual-qa-image-preview.md` — manual checklist for the
  loaded-editor state.
- `docs/claude-ui-redesign-brief.md` — original product UI brief.
- `AGENTS.md` — milestone scope rules.

The next agent picking this up should read sections 3.A first
(immediate wins) and section 4 (open questions) before scoping any
work.
