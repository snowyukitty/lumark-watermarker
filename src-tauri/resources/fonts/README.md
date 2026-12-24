# Lumark — bundled fonts

The engine embeds these fonts at compile time, for the native export and
the WASM preview alike. After replacing one, run `pnpm wasm:build` and
rebuild the app.

| File | Draws | Source |
|---|---|---|
| `NotoSansTC-Regular.otf` | Traditional Chinese, and most Japanese and Simplified Chinese | [noto-cjk](https://github.com/notofonts/noto-cjk), `Sans/SubsetOTF/TC/` |
| `LumarkSupplementJP-Regular.otf` | The JIS X 0208 characters missing above | Noto Sans JP, reduced by `scripts/build-cjk-supplement.py` |
| `LumarkSupplementSC-Regular.otf` | The GB 2312 characters missing above | Noto Sans SC, reduced by the same script |

Latin text uses **Inter Variable** at weight 600, from
`public/fonts/Inter-VariableFont_opsz,wght.ttf`.

CJK marks are thickened by 3 % of the font size so that they match the
weight of Inter beside them.

## Known limits

- **Korean and emoji are not covered.** Lumark names the characters it
  cannot draw and does not export. It never draws empty boxes.
- The full-width comma and full stop come from the Traditional Chinese
  font, which centres them. Japanese and Simplified Chinese usually set
  them at the lower left.

## Optional: Inter Bold

Put `Inter-Bold.ttf` in this folder to draw Latin marks heavier than the
built-in weight 600. Get the static **Bold** file from
<https://fonts.google.com/specimen/Inter>.

Restart Lumark after adding, replacing or removing it. The preview reads
the file once at startup while export reads it on each run, so without a
restart the two can differ.

## License

All fonts here are under the SIL Open Font License 1.1 (`OFL.txt`). Keep
that file next to them when you redistribute Lumark. The supplements are
Modified Versions, so they do not use the Reserved Font Name.
