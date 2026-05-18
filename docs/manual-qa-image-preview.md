# Manual QA — Image Preview (Milestone B.2)

This checklist verifies that the local image preview works correctly in a
real Tauri window after the B.2 fix. Run all items before sign-off.

## Setup

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

You should see the empty workbench. The Vite server binds to
`http://127.0.0.1:1993` (Windows-friendly port — see README).

## What the B.2 fix changes

Before B.2 the webview tried to load arbitrary user-picked file paths
through `convertFileSrc()`. Tauri 2 blocks that by default because the
asset protocol was never enabled and never scoped. The result on Windows
was a broken-image icon in the central canvas plus a blank tile in the
thumbnail strip.

After B.2:

- `load_images` (Rust) generates a JPG **thumbnail** (max 320 px) and a
  JPG **preview** (max 2000 px) for each picked image and saves them in
  `$APPCACHE/com.lumark.app/{thumbnails,previews}/<hash>.jpg`.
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
| 4 | Pick a file whose path contains spaces and CJK (e.g. `C:\Users\snowy\Pictures\我的 圖片.png`) | Loads correctly. No 403 / not found. | ☐ |
| 5 | Drag a file onto the empty workbench instead of using the picker | Same behaviour | ☐ |
| 6 | Switch between images in the left strip | Canvas updates without flicker; no broken icon | ☐ |
| 7 | Delete the cache file under `%LOCALAPPDATA%\com.lumark.app\previews\` while the app is open and reload | Canvas shows the *Preview unavailable* card (not a raw broken icon) | ☐ |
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

## Where the cache lives

| OS | Path |
|----|------|
| Windows | `%LOCALAPPDATA%\com.lumark.app\{thumbnails,previews}\` |
| macOS | `~/Library/Caches/com.lumark.app/{thumbnails,previews}/` |
| Linux | `~/.cache/com.lumark.app/{thumbnails,previews}/` |

Cache files are named `<16-hex-hash>.jpg` where the hash mixes the
canonical source path, the file size and the mtime. Editing the source
on disk invalidates the cache automatically.

## What did **not** change

- No cloud upload.
- No base64 of full-resolution images in Zustand.
- The original `image.path` is still what the export pipeline opens.
- Hidden mark text is still separate, still configuration-only.
- EXIF preservation is still disabled (Coming Soon).
- Milestone C invisible watermark is still not started.

## Why this is not in `pnpm check:ui-overflow`

`pnpm check:ui-overflow` runs in headless Chromium and cannot load
files via Tauri’s asset protocol because Tauri’s IPC layer isn’t
present. The overflow checker verifies layout shape only — it never
loaded real images even before B.2, which is why the bug slipped
through. This document is the manual companion that must be run after
any change to image loading, preview rendering, or the asset protocol
configuration.
