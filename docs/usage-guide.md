# Lumark — Usage Guide

A local-first, privacy-first desktop watermark tool. Everything in this
guide is operations you do **in the app**, not engineering — for
engineering see `handoff-to-codex.md`.

---

## 1. Install & first run

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev          # development window (live-reloads frontend; recompiles Rust on save)
# or for a one-shot production build
pnpm tauri build
```

The dev server binds to `http://127.0.0.1:19993`. The "1993" suffix
preserves the original Lumark port intent while sitting above the
low TCP ranges Windows tends to reserve (Hyper-V / WSL can push the
exclusion window past 2048, which is why the previous 1993 stopped
working on some boxes). If 19993 is also reserved on yours, see
README → dev setup for the workaround.

**Fonts** are built in: Inter for Latin text, and Noto Sans with two
supplements for Traditional Chinese, Simplified Chinese and Japanese.
Korean and emoji are not covered. Lumark names any character it cannot
draw and does not export until you replace it. For the optional heavier
Inter Bold, see `src-tauri/resources/fonts/README.md`.

**The first screen** asks for your mark and shows it on a bright, a dark
and a busy sample as you type. Press Enter to choose your pictures.

---

## 2. Load images

Three ways:

1. **Browse files** on the empty workbench — opens the OS file picker
   (PNG / JPG / WebP).
2. **Drag and drop** — drop one or more files anywhere into the
   Lumark window. Works on both the empty workbench and the live
   editor.
3. **Recent** — after you've loaded at least one image, the empty
   workbench shows up to 4 recent-file chips. Click to reopen. The
   list survives app restarts (capped at 20 files).

When you load images Lumark writes a small thumbnail and a 2000-px
preview JPG into `$APPCACHE/com.lumark.desktop/{thumbnails,previews}/`.
The webview only ever sees those cached files — your full-resolution
originals stay on disk where you put them and are only opened by Rust
during export.

---

## 3. Configure the visible watermark

The controls are in the right-hand inspector.

### Text
Type the visible mark. Multi-line is supported (press Enter). The text
you see here is what gets rendered on every image in the batch. Token
substitution from presets fills this field automatically — see §5.

### Look

Five complete styles, shown on the selected picture: **Signature**,
**Quiet**, **Centered**, **Pattern** and **Red stamp**. A look sets size,
color, position and pattern together and keeps your text. Change any
setting afterwards and it becomes your own style.

### Style

**Light or dark, automatically** picks the ink that reads best where the
mark sits, separately for each picture, and adds a soft edge only where
the background is busy. Turn it off to choose a color and an outline.

| Slider | What it controls |
|---|---|
| **Font size** | Logical size — interpreted as "px at a 1000-px-short-edge image" and scaled to your actual image. A 32 on a 1000-px image renders 32 px; on a 2000-px image it renders 64 px. Same logical size = same visual proportion on every photo. |
| **Color** | Shown when automatic ink is off. Hex `#RRGGBB`. Click the swatch for a colour picker or type the hex. |
| **Opacity** | 0–100 %. Applied exactly — no shadow pass, no double-draw, no compound alpha. |
| **Rotation** | Degrees. Honoured in both the live preview and the export. |

### Placement

| Control | What it controls |
|---|---|
| **Position** | 9-grid (top-left … bottom-right), or drag the mark on the picture. Same proportional model as ImageMagick `-gravity` and Lightroom's anchor. |
| **Tile / repeat** | Repeats the mark across the picture. Spacing is the clear gap between marks. |
| **Margin** | Distance from the edge in the same scaled units as font size — 24 means "24 px at the 1000-px reference". |

### Hidden mark

Separate from the visible text. When it is on, Lumark writes the hidden
text into the pixels and exports PNG, because lossy formats destroy it.
The same panel reads a hidden mark back out of a file.

---

## 4. Live preview

The central canvas renders the watermark with the same Rust engine used
by export, compiled to WASM and running inside the webview. The source
preview JPG is decoded into Canvas2D, clamped to a 1000-px short edge
for speed, then watermarked in-process. There is no CSS watermark
overlay and no Tauri IPC round-trip for live editing.

Position, size, rotation, colour, opacity, line spacing and overflow
behaviour all come from the same renderer as export. The only intended
difference is resolution: preview is lower-resolution for responsiveness;
export uses the original source image.

If the preview file or WASM engine fails to load you see a polished
"Preview unavailable" card instead of a broken-image icon.

---

## 5. Presets and tokens

The **Presets** page is a vocabulary for common watermark scenarios.
Open it from the sidebar.

### Token values

The fields at the top (Purpose / Platform / Name / Handle / Date) are
your **local** token store. Type once, reuse across presets. The date
field always starts at today.

### Built-in presets

Five categories ship:

- **Verification** — ID verification, one platform only, contract review,
  bank account opening, visa application. Large, centered warnings.
- **Protection** — Portfolio: `© {name}`.
- **Social** — Social post: `{handle}`.

Their wording follows the interface language.

Each row shows a sample of the mark, drawn enlarged by the same engine
that exports, with an example word for every token you have not filled
in. The chevron shows the full visible and hidden text, where empty
tokens stay as `{purpose}`.

### Applying a preset

Click **Apply** on the row. While a token in the visible text is empty,
the button says which one and takes you to its field. Lumark fills:

- `visibleMarkText` from the preset's `visibleTemplate`
- `hiddenMarkText` from the preset's `hiddenTemplate`
- Style defaults (font size, colour, opacity, position) from
  `configOverrides`

The preset's text and overrides land in your workspace — switch back
to the Workspace sidebar item to see them applied to the preview.

### Custom presets

Save the current text and style as a preset at the bottom of the Presets
page. Custom presets stay on this device until you delete them.

---

## 6. Output configuration

Sidebar → **Output**.

| Section | What to set |
|---|---|
| **Destination** | Click **Choose** to pick a folder. After you've picked one, the **↗** button next to it reveals the folder in your OS file manager. |
| **Format** | PNG (lossless), JPG (quality slider 1–100), WebP (lossless-only in v0.1 — the quality slider is disabled). |
| **Filename** | Four rules: `{original}_lumark`, `{original}_{date}`, `{prefix}_{original}`, `{original}_{suffix}`. The Example chip shows what your selected rule produces for a sample file. Lumark never overwrites your source, and two pictures with the same name in one batch get different file names. |
| **Metadata** | EXIF preservation is disabled in v0.1; the toggle is honest about it. |

The bottom card shows a live "Ready when…" summary with the queued
image count, effective format, and example filename — or a clear
"missing prerequisite" message (need images / need text / need
folder).

---

## 7. Export

Three places to start an export:

1. **Big Export button on the Output page** — when eligibility passes.
2. **Export button in the bottom action bar** — only visible in the
   editor; reflects the same eligibility.
3. **The `lumark` command line tool** (`crates/cli`).

While exporting:

- The button shows a spinner and "Exporting…".
- The action bar shows `current / total` progress live (streamed
  from Rust via a Tauri Channel).
- The terminal where you ran `pnpm tauri dev` prints `[lumark]` log
  lines for every step:

  ```
  [lumark] process_batch INVOKED: 3 image(s), format=Png, out_dir="…", text="…"
  [lumark] [1/3] processing: C:\path\to\src.png
  [lumark] [1/3] OK: wrote C:\out\src_lumark.png
  [lumark] process_batch DONE: 3/3 succeeded
  ```

After the run, the Output page shows per-image results (✓ for
success with the written path; ⚠ with the error message for failures)
and an **Open folder** button that reveals the destination in the OS
file manager.

---

## 8. Settings

Sidebar → **Settings**. Persisted across restarts in `localStorage`.

| Row | What it does |
|---|---|
| **Appearance** | System / Light / Dark theme. |
| **Language** | English / 日本語 / 繁體中文 / 简体中文. Auto-detected from your OS on first launch. |
| **Default output format** | What the Output page starts on for new sessions. |
| **Local-first** | Read-only summary — Lumark never uploads, never logins, never adds telemetry. |
| **Reset preferences** | Clears theme, language, output folder, watermark config, tokens, and recent files back to defaults. Asks for confirmation first. |

---

## 9. Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl/Cmd + O` | Open image picker |
| `Ctrl/Cmd + E` | Export when ready; otherwise open Output |
| `Ctrl/Cmd + 1` | Workspace |
| `Ctrl/Cmd + 2` | Presets |
| `Ctrl/Cmd + 3` | Output |
| `Ctrl/Cmd + 4` | Settings |
| `Ctrl/Cmd + ,` | Settings |

Shortcuts are ignored while typing in fields or changing form controls.

| Where the focus is | Keys |
|---|---|
| Image strip | `Up` / `Down` / `Home` / `End` select, `Delete` removes from the list |
| Looks, position grid | Arrow keys choose |
| Picture | Arrow keys move the mark, with `Shift` for larger steps |

---

## 10. Troubleshooting

### "Export does nothing"
Look at the `pnpm tauri dev` terminal for `[lumark]` log lines.

- **No `[lumark]` lines** → the Rust command was never invoked. Open
  Tauri DevTools (Ctrl-Shift-I) → Console for a JS exception.
- **`ABORT pre-flight: Output directory …`** → the chosen folder was
  deleted, renamed, or has no write permission. Pick again.
- **`FAIL: …`** → per-image error, also visible in the UI Export
  summary card.
- **`OK: wrote …` but no file** → antivirus / shadowing. Try a
  different destination folder (Desktop usually works).

### "Lumark has no letters for …"
No built-in font can draw these characters. Replace or remove them. The
exported file never contains empty boxes.

### "Lumark forgot my output folder after I quit"
Possible causes:
- You ran the **Reset preferences** button on Settings.
- Your browser-equivalent `localStorage` for the Tauri webview was
  cleared.
- The persisted-store schema bumped (we're on v1; future versions
  will migrate cleanly).

### "Settings → Language switch doesn't apply everywhere"
Refresh the window (Ctrl-R). Most strings hot-swap; a handful of
toast-style fallbacks read at first render and need a remount.

### "The thumbnail in the strip looks wrong"
Thumbnails come from `$APPCACHE/com.lumark.desktop/thumbnails/<hash>.jpg`.
If a thumbnail is stale (you replaced the source file with a totally
different image at the same path with the same mtime — unusual),
delete that file from the cache directory and reload.

---

## 11. What v0.1 does **not** do

Honest list — these are roadmap items, not features:

- ❌ EXIF preservation. Exports carry no EXIF data. The colour profile is
  kept in PNG, JPG and WebP.
- ❌ Korean text and emoji in marks.
- ❌ A choice of font.
- ❌ Signed builds / notarized releases.

See `docs/ux-review-and-roadmap.md` for the prioritized list and
rough effort estimates.

---

## 12. Where things live

| What | Path |
|---|---|
| App cache (thumbnails, previews) | Windows `%LOCALAPPDATA%\com.lumark.desktop\` / macOS `~/Library/Caches/com.lumark.desktop/` / Linux `~/.cache/com.lumark.desktop/` |
| Persisted settings + recent files | The Tauri webview's `localStorage` (per-app, per-user) |
| Optional fonts | `src-tauri/resources/fonts/` |
| Engineering docs | `docs/` |
| Historical UI iterations | `docs/archive/` |

---

## 13. Resuming work later

If you're picking up this project in a fresh agent session, read in
this order:

1. `AGENTS.md` — scope, rules, milestone status, dev commands.
2. `docs/v0.1-preview-alpha-freeze.md` — state-of-project snapshot.
3. `docs/handoff-to-codex.md` — full engineering handoff log.
4. `docs/usage-guide.md` — this file.
5. `docs/ux-review-and-roadmap.md` — what to build next.
6. `docs/wake-up-prompt.md` — paste-ready brief for a new session.
