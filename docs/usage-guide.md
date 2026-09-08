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

**Fonts** — Inter Variable (Latin) is embedded at compile time. The
TC subset of Noto Sans TC is **bundled** in
`src-tauri/resources/fonts/NotoSansTC-Regular.otf` under the SIL
Open Font License v1.1; the engine loads it at runtime and uses it
for any watermark text containing non-ASCII characters. One optional
runtime drop-in is also supported:

| File | Where to put it | What you gain |
|---|---|---|
| `Inter-Bold.ttf` | `src-tauri/resources/fonts/` | Optional true bold for both native export and WASM preview. Without it, both paths use the same synthetic-bold approximation (2-pass +1-px offset over Inter Regular). |

You can also replace `NotoSansTC-Regular.otf` with a different CJK
font (same filename); the engine also looks for
`NotoSansTC-Regular.ttf` and `NotoSansCJKtc-Regular.otf` as fallback
filenames in that folder. Drop the file, restart `pnpm tauri dev` so
the Rust side reloads, done. See
`src-tauri/resources/fonts/README.md` for download links.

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

The right-hand inspector has three sections:

### Text
Type the visible mark. Multi-line is supported (press Enter). The text
you see here is what gets rendered on every image in the batch. Token
substitution from presets fills this field automatically — see §5.

### Style

| Slider | What it controls |
|---|---|
| **Font size** | Logical size — interpreted as "px at a 1000-px-short-edge image" and scaled to your actual image. A 32 on a 1000-px image renders 32 px; on a 2000-px image it renders 64 px. Same logical size = same visual proportion on every photo. |
| **Color** | Hex `#RRGGBB`. Click the swatch for a colour picker or type the hex. |
| **Opacity** | 0–100 %. Applied exactly — no shadow pass, no double-draw, no compound alpha. |
| **Rotation** | Degrees. Honoured in both the live preview and the export. |

### Placement

| Control | What it controls |
|---|---|
| **Position** | 9-grid (top-left … bottom-right). Same proportional model as ImageMagick `-gravity` and Lightroom's anchor. |
| **Margin** | Distance from the edge in the same scaled units as font size — 24 means "24 px at the 1000-px reference". |

### Hidden mark (LSB)

The hidden-mark panel supports embedding and extraction. Enable embed
mode and enter the separate hidden text; export saves PNG to preserve
the pixel data. In extract mode, choose an image and extract its message.
LSB messages do not survive JPEG recompression reliably and are not
cryptographic proof of ownership.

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
field auto-fills to today.

### Built-in presets

Five categories ship:

- **Verification** — ID Verification, Platform Only, Contract Review,
  Bank Account Opening, Visa Application. These render large,
  high-opacity, centre-positioned warnings. The built-in templates
  ship with Traditional-Chinese defaults aimed at ID/verification
  submissions — e.g. `僅供 {purpose} 使用` ("For {purpose} use only")
  and `合約審閱用 — 禁止轉載` ("For contract review — no
  redistribution"). Edit the template text for any language you need.
- **Protection** — Portfolio Protection: `© {name} {date}`.
- **Social** — Social Post: `{handle}`.

Each preset row shows a small **rendered preview chip** of the
watermark on a generic gradient sample, plus a chevron that expands
to show the rendered Visible and Hidden previews using your current
token values. Empty tokens appear as `{purpose}` literals so you can
spot what's missing before applying. The preview chip uses the same
Rust render path the real export uses, so what you see is what you
get on a 1000-px-short-edge image. Preview JPGs are cached under
`$APPCACHE/com.lumark.desktop/preset-previews/`; editing tokens
re-renders affected presets after a short debounce.

### Applying a preset

Click **Apply** on the row. Lumark fills:

- `visibleMarkText` from the preset's `visibleTemplate`
- `hiddenMarkText` from the preset's `hiddenTemplate`
- Style defaults (font size, colour, opacity, position) from
  `configOverrides`

The preset's text and overrides land in your workspace — switch back
to the Workspace sidebar item to see them applied to the preview.

### Custom presets

There's a `savePreset` / `loadPresets` helper in `src/lib/tauri.ts`
backed by `localStorage`. v0.1 doesn't expose a UI to create custom
presets — they exist as a stub for a future "Save as preset" button.

---

## 6. Output configuration

Sidebar → **Output**.

| Section | What to set |
|---|---|
| **Destination** | Click **Choose** to pick a folder. After you've picked one, the **↗** button next to it reveals the folder in your OS file manager. |
| **Format** | PNG (lossless), JPG (quality slider 1–100), WebP (lossless-only in v0.1 — the quality slider is disabled). |
| **Filename** | Four rules: `{original}_lumark`, `{original}_{date}`, `{prefix}_{original}`, `{original}_{suffix}`. The Example chip shows what your selected rule produces for a sample file. Lumark never overwrites your source — if a filename collision would happen, an `_lumark` suffix is appended defensively. |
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
3. (No CLI yet.)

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

Hidden-mark text, if any, is **not** embedded — the export warns
about this in a note above the summary card. Embedding lands with
Milestone C.

---

## 8. Settings

Sidebar → **Settings**. Persisted across restarts in `localStorage`.

| Row | What it does |
|---|---|
| **Appearance** | System / Light / Dark theme. |
| **Language** | English / 日本語 / 繁體中文 / 简体中文. Auto-detected from your OS on first launch. |
| **Default output format** | What the Output page starts on for new sessions. |
| **Local-first** | Read-only summary — Lumark never uploads, never logins, never adds telemetry. |
| **Experimental** | Invisible watermark processing toggle — disabled until Milestone C. |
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

### "Exported text weight looks different"
By default both the WASM preview and native export use the same
synthetic-bold fallback, so the weight should match. If you add the
optional `Inter-Bold.ttf` drop-in and restart Lumark, native export
loads it directly and the preview receives the same validated bytes
during WASM startup. Both paths then use true Inter Bold together.

### "Exported CJK text is missing / shows tofu"
The bundled `NotoSansTC-Regular.otf` is missing from
`src-tauri/resources/fonts/` (or has been replaced with an
unreadable file). The engine should refuse to export with a clear
error message in this case — if you're seeing tofu boxes instead,
that's a bug worth reporting.

### "Preset preview chip says 'Preview unavailable'"
Either the substituted text is empty (fill in the required token
above), or the engine couldn't render the preview — usually because
the bundled CJK font is missing or unreadable. The error text in the
chip tooltip (hover) carries the specific reason.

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

- ❌ Real invisible watermark embed/extract (Milestone C).
- ❌ EXIF preservation (planned post-B).
- ❌ Image / logo watermark (text only).
- ❌ Tile / diagonal repeat mode (single-position only).
- ❌ Drag-to-position in the canvas (use the 9-grid + margin).
- ❌ Save / load custom watermark profiles as JSON files.
- ❌ Command-line interface.
- ❌ Signed builds / notarized releases.

See `docs/ux-review-and-roadmap.md` for the prioritized list and
rough effort estimates.

---

## 12. Where things live

| What | Path |
|---|---|
| App cache (thumbnails, previews, preset-previews) | Windows `%LOCALAPPDATA%\com.lumark.desktop\` / macOS `~/Library/Caches/com.lumark.desktop/` / Linux `~/.cache/com.lumark.desktop/` |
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
