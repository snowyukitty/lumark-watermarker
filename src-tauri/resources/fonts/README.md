# Lumark — bundled fonts

This folder is where Lumark looks for two runtime-loaded fonts:

- **`NotoSansTC-Regular.otf`** — CJK rendering (中文 / 日本語 / 한국어).
  **Bundled in this repository** under the SIL Open Font License v1.1
  (see `OFL.txt`). The engine loads it at startup and uses it for any
  watermark text containing non-ASCII characters. If the file is
  missing or unreadable, the engine returns a clear error for CJK
  text and Latin watermarks continue to work.

  Source: Google `notofonts/noto-cjk` repo,
  `Sans/SubsetOTF/TC/NotoSansTC-Regular.otf` — the
  Traditional-Chinese subset (≈ 5.7 MB), much smaller than the
  17 MB pan-CJK `NotoSansCJKtc-Regular.otf`.

  You can swap in a different font by replacing the file. The engine
  also tries `NotoSansTC-Regular.ttf` and `NotoSansCJKtc-Regular.otf`
  as fallback filenames in the same folder.

- **`Inter-Bold.ttf`** *(optional)* — true Latin bold outlines for both
  exported files and the live preview. Native export reads the file
  directly; the WASM preview receives the same validated bytes once at
  startup. Without this file, both paths use the same synthetic-bold
  approximation (each glyph drawn twice with a 1-px horizontal offset).
  The fallback is honest, but the *letterforms* are still Inter
  Regular's; true bold has slightly different proportions, especially
  on `a`, `g`, `e`.

  Download from <https://fonts.google.com/specimen/Inter> — pick the
  static **Bold** file, rename to `Inter-Bold.ttf`, drop it here.

### Restart after dropping or replacing fonts

After dropping a new font, restart Lumark (or `pnpm tauri dev`)
before trusting preview/export parity. The bytes are picked up as a
**session snapshot**:

- The WASM live preview reads the optional `Inter-Bold.ttf` exactly
  once during webview bootstrap and pins those bytes for the
  session. A font added mid-session does **not** retroactively
  appear in the live preview.
- The native export path currently re-reads the resources folder per
  operation, so a mid-session drop-in *would* take effect on the next
  export — but the preview would still be showing the synthetic-bold
  approximation. That asymmetry is the reason to restart: it keeps
  WYSIWYG honest.

If the file is missing or unreadable on startup, both paths fall
back to synthetic bold. Same restart rule applies after replacing
the file with a different bold static (e.g., switching between
`Inter-Bold.ttf` and `Inter-Bold.otf`).

## Latin / ASCII text

Latin text always works out of the box — Lumark embeds the **Inter**
variable font at compile time from
`public/fonts/Inter-VariableFont_opsz,wght.ttf` (already part of this
repo).

## License notes

`NotoSansTC-Regular.otf` is © Google, distributed under the SIL Open
Font License v1.1 (see `OFL.txt`). The license permits
redistribution including in bundled applications. If you fork
Lumark, keep `OFL.txt` next to the font.

If you replace `NotoSansTC-Regular.otf` with a different font, you
are responsible for ensuring that font's license permits
redistribution.

## What happens when the font is missing

The engine still loads and Latin watermarks still export. If the
user tries to export a watermark whose text contains any non-ASCII
character and no CJK font is found, the export command returns a
clear error message instructing the user to place the font here.
No fake success. The same applies to the preset preview pipeline:
any preset whose substituted text contains CJK characters will
show a "Preview unavailable — CJK font missing" chip on the
Presets page instead of a tofu image.
