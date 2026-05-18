# Lumark — bundled fonts

This folder is where Lumark looks for two **optional** fonts the engine
can upgrade to at runtime:

- **`Inter-Bold.ttf`** — pixel-accurate Latin bold (matches the CSS
  preview's `font-weight: 700`). Without this file, Lumark falls back
  to a synthetic-bold approximation (each glyph drawn twice with a
  1-px horizontal offset). The fallback is honest but the
  *letterforms* are still Inter Regular's; true bold has slightly
  different proportions, especially on `a`, `g`, `e`.

  Download from <https://fonts.google.com/specimen/Inter> — pick the
  static **Bold** file, rename to `Inter-Bold.ttf`, drop it here.

- **`NotoSansTC-Regular.otf`** — CJK rendering (中文 / 日本語 / 한국어).
  Without this file, Latin watermarks still work; CJK watermarks
  return a clear error instead of producing tofu boxes.

  Download from <https://fonts.google.com/noto/specimen/Noto+Sans+TC>
  — pick the **Regular** weight, rename to `NotoSansTC-Regular.otf`,
  drop it here.

The rest of this file documents the original CJK drop-in. The
Inter-Bold drop-in works the same way: drop the file, restart
`pnpm tauri dev` so the Rust side reloads, and the engine starts
using it.

## Latin / ASCII text

Latin text always works out of the box — Lumark embeds the **Inter**
variable font at compile time from `public/fonts/Inter-VariableFont_opsz,wght.ttf`
(already part of this repo).

## CJK text (中文 / 日本語 / 한국어)

For CJK rendering the engine looks for a separate font at runtime:

```
src-tauri/resources/fonts/NotoSansTC-Regular.otf
```

Drop the file there once and CJK strings will render. The file is **not
included in this repository** because we never copy fonts the project does
not have a redistribution license for. Noto Sans TC itself is published
under the SIL Open Font License, so you can redistribute it freely once
you have downloaded it.

### Where to get it

Official source: <https://fonts.google.com/noto/specimen/Noto+Sans+TC>

Pick the **regular** weight, rename the file to
`NotoSansTC-Regular.otf`, and place it in this folder.

### What happens when the font is missing

The engine still loads and Latin watermarks still export. If the user
tries to export a watermark whose text contains any non-ASCII character
and no CJK font is found, the export command returns a clear error
message instructing the user to place the font here. No fake success.
