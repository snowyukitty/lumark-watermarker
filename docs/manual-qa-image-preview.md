# Manual QA — Image Preview and Batch Confidence

## September checkpoint acceptance (not yet run)

The 2026-09-08 browser suite passes with synthetic IPC; it does not replace
this real Tauri checklist. Desktop automation was unavailable (missing
computer-use native pipe). Run against the packaged installer as well as dev.
Use generated local fixtures rather than private photographs for evidence.

- [ ] Open PNG/JPG/WebP through the native dialog and folder drop; cancel the
  dialog and confirm the working set is unchanged. Reopen recent files.
- [ ] Inspect cached images via the scoped asset protocol, with no missing
  preview or console errors. Test 960×600 and the normal window sizes.
- [ ] Select a transparent logo larger than 2000 pixels. Compare its footprint
  in preview and full-resolution export. Check alpha edges separately:
  cached source previews are intentionally white-flattened JPEGs.
- [ ] Replace logos rapidly, including while switching pages. Verify only
  the latest one appears; disable/remove it and verify it disappears.
- [ ] Restart with a saved logo; move/delete the test asset, verify relink
  guidance, and select it again at the same or a different path.
- [ ] Drag/nudge text; test CJK, rotation, outline, custom position and tiling.
  Change an invalid color back to valid and confirm the preview recovers.
- [ ] Export a selected subset with per-image overrides. Change settings while
  running; verify that outputs retain the starting settings.
- [ ] Cancel a batch, inspect retained successes and unfinished items, then
  retry. Verify only unfinished items run and use the original settings.
- [ ] Export twice into the same destination, including sources sharing a
  basename. Confirm originals and earlier outputs remain unchanged.
- [ ] Embed hidden text while JPG is selected. Confirm PNG in the output
  summary and actual results, then extract the message from the PNG.
- [ ] Save/load a profile and confirm legacy import, missing-logo relinking,
  and invalid-profile rejection without partial setting changes.
- [ ] Reveal results after changing the next run's folder; the original
  run's destination must open. Inspect all result rows and long errors.
- [ ] Check translated controls and keyboard access in all four locales.

Record build/commit, fixtures, actual outcomes and screenshots in the session
handoff before marking desktop acceptance complete.

## Historical B.2 asset-protocol checklist

This checklist verifies that the local image preview works correctly in a
real Tauri window after the B.2 fix. Run all items before sign-off.

## Setup

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

You should see the empty workbench. The Vite server binds to
`http://127.0.0.1:19993` (Windows-friendly port — see README).

## What the B.2 fix changes

Before B.2 the webview tried to load arbitrary user-picked file paths
through `convertFileSrc()`. Tauri 2 blocks that by default because the
asset protocol was never enabled and never scoped. The result on Windows
was a broken-image icon in the central canvas plus a blank tile in the
thumbnail strip.

After B.2:

- `load_images` (Rust) generates a JPG **thumbnail** (max 320 px) and a
  JPG **preview** (max 2000 px) for each picked image and saves them in
  `$APPCACHE/com.lumark.desktop/{thumbnails,previews}/<hash>.jpg`.
- `tauri.conf.json` enables the asset protocol with scope limited to
  `$APPCACHE/**` plus `$APPDATA/**` / `$APPLOCALDATA/**`.
- The frontend renders the cached **thumbnail** in the sidebar and the
  cached **preview** in the central canvas. Both have an `onError`
  fallback that shows a polished “Preview unavailable” card instead of
  a broken-image icon.
- The original full-resolution file is **never** exposed to the webview.
  Real export still opens the original `path` from Rust.

## Checklist

| # | Test | Expected | Pass? |
|---|------|----------|-------|
| 1 | Click **Browse files** and select a PNG from `Downloads/` | Thumb appears in left strip, preview fills the canvas | ☐ |
| 2 | Repeat with a JPG | Same | ☐ |
| 3 | Repeat with a WebP | Same (WebP decoded by Rust, served as JPG preview) | ☐ |
| 4 | Pick a file whose path contains spaces and CJK (e.g. `C:\Users\<you>\Pictures\我的 圖片.png`) | Loads correctly. No 403 / not found. | ☐ |
| 5 | Drag a file onto the empty workbench instead of using the picker | Same behaviour | ☐ |
| 6 | Switch between images in the left strip | Canvas updates without flicker; no broken icon | ☐ |
| 7 | Delete the cache file under `%LOCALAPPDATA%\com.lumark.desktop\previews\` while the app is open and reload | Canvas shows the *Preview unavailable* card (not a raw broken icon) | ☐ |
| 8 | Resize the window down to 1280×800 | Image strip stays ~208 px wide, no horizontal overflow, preview still fits | ☐ |
| 9 | Resize the window up to 1440×900 | Image strip widens to ~232 px, preview is generous | ☐ |
| 10 | Open Output, pick an output folder, click **Export** | Real watermarked file written to the chosen folder. Source file untouched. | ☐ |
| 11 | DevTools → Network tab during a fresh image load | Two requests to `http://asset.localhost/...` (the cached JPGs). No `file:///` URLs. No 403. | ☐ |
| 12 | DevTools → Console after the fix | No `Refused to load the image` CSP errors. No `Failed to load resource: net::ERR_ACCESS_DENIED`. | ☐ |

## Export-and-look (REQUIRED for engine / preview / asset-protocol changes)

The above 12 items verify image *loading* and *layout*. They do NOT
verify that the exported file matches the preview. The headless
`pnpm check:ui-overflow` cannot do this either. The only way to catch
the class of bug we shipped in B.3a (colour distortion and lost
rotation) is to open the file with your eyes.

| # | Test | Expected | Pass? |
|---|------|----------|-------|
| E1 | Pick a colourful image. Set visible text. Move the **Rotation** slider to -30°. Watch the preview. | Preview text rotates -30°. | ☐ |
| E2 | Export. Open the exported PNG. | Exported text is rotated -30° to match the preview. | ☐ |
| E3 | Set **Color** to a light grey (e.g. `#978282`) and **Opacity** to 19 %. Watch the preview. | Preview text is faint and grey. | ☐ |
| E4 | Export. Open the exported file. | Exported text is the same faint grey — not black, not noticeably darker than the preview. | ☐ |
| E5 | Set **Font size** to 80 and **Position** to bottom-right with **Margin** 24. Watch the preview. | Preview text sits in the bottom-right corner with ~24-px slider margin (scaled to image). | ☐ |
| E6 | Export. Open the exported file. | Exported text occupies the same relative position and the same relative size as the preview. | ☐ |
| E7 | Click the **Open folder** button on the Output page after export succeeds. | OS file manager opens to the destination folder. On Windows the file may be selected. | ☐ |

If any of E1–E6 fail, the preview-and-export contract has regressed
and the change should NOT be marked done. The contract lives in
`src-tauri/src/engine/visible.rs` (top-of-file comment) and is
mirrored in `src/components/editor/PreviewCanvas.tsx`.

## When the export "did nothing"

If you click Export and no file appears in the chosen folder, do the
following in this order:

1. **Look at the `pnpm tauri dev` terminal.** Every export run now
   logs lines like:

   ```
   [lumark] process_batch: 3 image(s), format=Png, out_dir="C:\\out", text="hello"
   [lumark] [1/3] processing: C:\path\to\src.png
   [lumark] [1/3] OK: wrote C:\out\src_lumark.png
   [lumark] process_batch done: 3/3 succeeded
   ```

   If you see **no `[lumark]` lines at all**, the Rust command was
   never invoked — that means the frontend never reached `invoke()`.
   Check the DevTools console for a JavaScript error before
   `processBatch()` runs.

2. **If you see `[lumark] process_batch ABORT: Output directory does
   not exist`**, the folder was deleted out from under the app (or
   the path has a typo). Pick the folder again.

3. **If you see `[lumark] ... FAIL: ...` for every image**, read the
   error message — it's also displayed in the UI under the Export
   summary card.

4. **If you see `[lumark] ... OK: wrote ...` but the file isn't
   really there**, your AV / file system might be quarantining the
   write. Try a different folder under your home directory.

5. **If you don't see the `[lumark]` logs after a Rust-side change**,
   your `pnpm tauri dev` is running a stale binary. Stop it
   (Ctrl-C), run `pnpm tauri dev` again to rebuild the Rust side.
   `pnpm dev` alone (frontend HMR) does NOT recompile Rust.

## Where the cache lives

| OS | Path |
|----|------|
| Windows | `%LOCALAPPDATA%\com.lumark.desktop\{thumbnails,previews}\` |
| macOS | `~/Library/Caches/com.lumark.desktop/{thumbnails,previews}/` |
| Linux | `~/.cache/com.lumark.desktop/{thumbnails,previews}/` |

Cache files are named `<16-hex-hash>.jpg` where the hash mixes the
canonical source path, the file size and the mtime. Editing the source
on disk invalidates the cache automatically.

## Live editor preview (B.8 WASM engine in webview)

Every preview pixel comes from the Rust engine compiled to WASM and
running inside the webview. There is no CSS overlay, no `<img>` swap,
and no Tauri IPC round-trip for watermark preview renders. The source
preview JPG is fetched through the asset protocol, decoded with
`createImageBitmap`, copied into Canvas2D as RGBA, then rendered by
`render_watermark` from `src/wasm-engine/`.

| # | Test | Expected | Pass? |
|---|------|----------|-------|
| L1 | Load any image. Type `CUTE ME~~~~~~~~~`. | The text appears directly on the canvas with no flash, no CSS-to-engine swap, and no two-stage visual. | ☐ |
| L2 | With the text above visible, set font 97, opacity 100, position center, rotation -25°, color `#FF4444`. | Preview shows a single line `CUTE ME~~~~~~~~~` overflowing the image bounds on both sides at -25°. | ☐ |
| L3 | Click Export. Open the exported file. | Exported text occupies the **same proportional region and angle** as the preview. Both sides overflow equally. The only visible difference is that the export is at full source resolution (sharper) while the preview is at display resolution; the watermark itself is identical. | ☐ |
| L4 | Drag the font-size slider from 32 to 120 continuously. | The canvas updates from the latest WASM render without a debounce backlog. Release → preview catches up promptly without visible renderer switching. | ☐ |
| L5 | Type a multi-line watermark: `LONG LINE`, press Enter, `SHORT`. Switch position to **bottom-right**. | Both lines have their **right edges aligned** (engine's per-line right-align for *Right anchors). Line spacing equals font height. | ☐ |
| L6 | Switch the same multi-line text to **top-left**. | Both lines have their **left edges aligned**. | ☐ |
| L7 | Switch to **center**. | Both lines centered relative to each other. | ☐ |
| L8 | Type any CJK text (e.g. `僅供 測試 使用`). | Preview renders using the bundled Noto Sans TC. If the bundled font is missing, the canvas shows the "Preview unavailable" card with the engine's "needs CJK font" message — no tofu. | ☐ |
| L9 | Resize the Lumark window so the canvas grows or shrinks. | The canvas remains correctly framed. The watermark relationship to the image remains proportional; there is no disk live-preview cache created. | ☐ |
| L10 | DevTools → Network tab while editing sliders/text. | Asset requests happen when the source preview image loads. Watermark edits do **not** create repeated `live-previews` JPG requests because rendering is in-process WASM. | ☐ |

## Preset previews (B.6)

The Presets page now renders a real watermark preview chip per
preset onto a generic 1000×667 gradient sample. These need a quick
manual check after any change to the engine, the preset list, the
sample generator, or `commands/preset_previews.rs`.

| # | Test | Expected | Pass? |
|---|------|----------|-------|
| P1 | Open the Presets page on a fresh app (no token values filled in) | Each row shows an 88×48 chip with the preset's watermark rendered on a warm-to-cool gradient. The text uses `{purpose}` / `{name}` literals where tokens are empty. | ☐ |
| P2 | Type a value into a token field (e.g. Purpose) | Affected previews re-render within ~300 ms; chip flashes to the loading pulse, then updates. | ☐ |
| P3 | Inspect `%LOCALAPPDATA%\com.lumark.desktop\preset-previews\` | One `<16-hex>.jpg` per (preset, token-substituted text, config) combo. Editing tokens adds entries; doesn't clobber old ones. | ☐ |
| P4 | **Compile-time guard.** Temporarily rename `src-tauri/resources/fonts/NotoSansTC-Regular.otf` to `.otf.bak` and try to run `pnpm tauri dev` (or `cargo check` from `src-tauri/`). | The build fails with `resource path 'resources\fonts\NotoSansTC-Regular.otf' doesn't exist`. This is intentional — `bundle.resources` in `tauri.conf.json` validates resource paths at compile time so a packaged installer can never ship without the bundled font. Rename back to clear the failure. | ☐ |
| P5 | **Runtime fallback (engine path).** Run `cargo test -p lumark cjk_without_font_errors_cleanly`. | Passes. This verifies the exact error message that bubbles up to the frontend chip when `Fonts::load()` would return `cjk: None` at runtime (which can only happen post-install — e.g. antivirus quarantine of the shipped font). The frontend chip then renders that string in its tooltip. There is no way to trigger this path from a dev tree without also removing the `bundle.resources` entry, because the compile-time guard fires first. | ☐ |

## What did **not** change

- No cloud upload.
- No base64 of full-resolution images in Zustand.
- The original `image.path` is still what the export pipeline opens.
- Hidden mark text stays separate; actual LSB embedding is PNG-only.
- EXIF preservation is still disabled (Coming Soon).
- Hidden-message extraction reports real results; LSB is not resilient ownership proof.

## Why this is not in `pnpm check:ui-overflow`

`pnpm check:ui-overflow` runs in headless Chromium and cannot load
files via Tauri’s asset protocol because Tauri’s IPC layer isn’t
present. The current checker loads generated browser fixtures and runs the real
WASM renderer against a synthetic IPC boundary. It verifies state/effects
and layout, but not native file dialogs, filesystem operations or scoped
asset loading. The older checker only covered empty-page layout. This document is the manual companion that must be run after
any change to image loading, preview rendering, or the asset protocol
configuration.
