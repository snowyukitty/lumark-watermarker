# Lumark Privacy Notes

Lumark is a local-first desktop application. This document describes
exactly what data it touches, where that data lives, and how to
remove it. The short version: **nothing ever leaves your machine.**

## What Lumark never does

- No cloud upload, no sync, no account, no login.
- No telemetry, analytics, crash reporting, or update checks.
- No network calls of any kind: the Rust backend contains no HTTP
  client, and the frontend only fetches from the local Tauri asset
  protocol (cached preview files) and the bundled WASM module.

If you watch Lumark with a network monitor, you should see zero
outbound traffic. If you ever see any, treat it as a bug and report
it (see `SECURITY.md`).

## What Lumark stores, and where

### Application state (localStorage)

The webview persists a single JSON blob (key `lumark.store.v1`)
containing:

- UI settings: theme, language, default output format;
- watermark configuration: visible text config, image-overlay
  config, invisible-mark config, and the path of a chosen logo file;
- preset **token values** you typed (purpose / platform / name /
  handle / date);
- **recent image paths** (paths only — never image content);
- recent colours and panel-layout state.

This lives inside the app's webview profile directory under your OS
user profile and never leaves the machine.

### Image caches

To keep the editor fast, Lumark writes downscaled derivatives of
your images to the app cache directory
(`%LOCALAPPDATA%\com.lumark.desktop\` on Windows):

- `thumbnails/` — ≤320 px thumbnails;
- `previews/` — ≤2000 px preview JPGs;
- `live-previews/` — legacy rendered previews;
- `preset-previews/` — preset chips rendered on a synthetic gradient
  sample (no user image content).

Cache files are keyed by path + size + modification time. They are
derivatives of images you explicitly opened.

### Exports

Watermarked files are written only to the output folder you choose.
The exporter refuses to overwrite the source file.

## EXIF and metadata behaviour

Exports are **freshly re-encoded**. Source metadata — EXIF, GPS
coordinates, camera serial numbers, editing history — is **not**
copied into the watermarked output. v0.1 has no EXIF-preservation
option; when one arrives it will be opt-in.

Note the flip side: if you *want* copyright metadata inside the
output file, v0.1 cannot do that yet — the watermark itself is the
mark.

## Invisible watermark (LSB steganography)

The hidden-text feature embeds your message in the least-significant
bits of pixel data, locally. The message is stored nowhere except
the output PNG itself and your local settings. Anyone with the image
and an LSB extractor can read it — it is a watermark, not
encryption. Do not embed secrets.

## Logs

Export runs print `[lumark]` diagnostic lines (file names, output
paths, error messages) to the terminal **only when you launch Lumark
from a terminal** (e.g. `pnpm tauri dev`). Nothing is written to log
files and nothing is transmitted.

## Removing all traces

1. In Lumark: **Settings → Reset preferences** clears the persisted
   state (theme, language, configs, tokens, recent files).
2. Delete the cache directory: `%LOCALAPPDATA%\com.lumark.desktop\`.
3. Uninstall the app (Windows: standard uninstaller entry).
4. Your exports are yours — delete them wherever you saved them.
