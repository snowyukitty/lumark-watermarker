# Changelog

Lumark versioning: pre-1.0, `v0.x` tags. Release candidates are
tagged `v0.x.y-rcN`; detailed notes live in `docs/releases/` (current)
and `docs/archive/releases/` (superseded). Until `v1.0`, minor
versions may change behaviour without deprecation cycles.

## Unreleased (since v0.1.0-rc3)

Marks that read, and a first run that shows them:

- **First screen** asks for your mark and shows it on a bright, a dark
  and a busy picture as you type.
- **Looks**: Signature, Quiet, Centered, Pattern and Red stamp, shown on
  your own picture. New installs start with Signature.
- **Automatic ink** picks light or dark for each picture in a batch.
  Saved settings and profiles keep the colour they had.
- **Better lettering**: real semi-bold Inter, clean outlines at any
  width, no dark fringe on rotated text, and patterns whose spacing is
  the visible gap between marks. Existing marks look slightly different,
  and saved pattern spacing is translated to the new meaning. For the CLI,
  `--tile-spacing` now means the gap.
- **Fixed**: Japanese and Simplified Chinese characters drawn as empty
  boxes; portrait photos marked and exported sideways; two pictures with
  the same name overwriting each other's export; ICC colour profiles
  dropped; an edited picture keeping its old preview when opened again; custom presets and logo position lost on restart; the date
  token staying on an earlier day; unfilled `{tokens}` exported as text.
- **Export never replaces a file**: a name that is taken gets a number,
  whether it belongs to a source, an earlier export or something else.
  Every picture must have a mark, or the export says which one lacks it.
  Custom file names cannot lead out of the output folder.
- **Changed**: text with a character no bundled font can draw (Korean,
  emoji) is refused, and the characters are named.
- **New icon**: a cat that signs a picture by walking over it, in the
  window, the taskbar, the installer and the app itself.
- **Presets** follow the interface language, show a readable sample and
  lead to the token that still needs a value.
- **Keyboard**: arrow keys move through the image strip, looks, position
  grid and the mark on the canvas; Delete removes an image.
- **Faster**: batches and imports use several cores.
- **Checks**: `pnpm check:parity` proves that preview and export draw
  identical bytes; `pnpm test` covers the main flow.


The v0.1 closing series, on branch `ui-v3-product-flow`:

- **Image / logo overlay watermark** with scale, opacity, position,
  and margin controls.
- **Invisible watermark (LSB steganography)** — embed + extract,
  PNG-only, honest destruction warnings for lossy formats.
- **Tile / repeat mode** with configurable spacing.
- **PDF export** (single page per image) and pre-export file-size
  estimates.
- **Standalone CLI** (`crates/cli`): text, overlay, tile, hidden
  text, and PDF output driven by the same engine.
- **Watermark profiles** — save/load full setups as `.lumark` JSON.
- **Per-image overrides**, multi-select in the thumbnail strip, and
  save-as-preset.
- Editor polish: drag-to-position with golden-ratio + thirds snap
  guides, live bbox handles, canvas colour pipette, recent colours,
  live watermarked thumbnails, strip virtualization, rotation snap.
- UX polish (B.9): collapsible strip, text stroke/outline, curated
  palette, inline output-folder picker, default dark theme.
- Dependency hygiene: dev-toolchain advisories resolved
  (vite ≥ 7.3.6, @babel/core ≥ 7.29.6); production dependency audit
  clean.
- Publication prep: rewritten README, added `PRIVACY.md`,
  `SECURITY.md`, `THIRD_PARTY_NOTICES.md`, font license files
  completed for Inter and Noto Sans TC.
- **Licensed under MIT** (`LICENSE`); `license` metadata added to
  `package.json` and all workspace crates.
- Hardened the webview with an explicit Content-Security-Policy
  (`default-src 'self'` plus only the app's real needs).
- Translated internal Chinese developer notes to English for
  contributor readability (product i18n untouched).

## v0.1.0-rc3 — 2026-05-19

Third Windows release candidate. Unsigned NSIS installer built and
validated in CI. See `docs/releases/v0.1.0-rc3.md` for hashes and
known issues.

## v0.1.0-rc2 — 2026-05-19

Superseded. See `docs/archive/releases/v0.1.0-rc2.md`.

## v0.1.0-rc1 — 2026-05-19

Superseded. See `docs/archive/releases/v0.1.0-rc1.md`.

## v0.1-preview-alpha — 2026-05-18

Initial feature freeze (`df8a502`): real visible-watermark export
(PNG/JPG/WebP-lossless), WASM single-renderer WYSIWYG preview,
presets + tokens, four-locale UI, batch export with per-image
results, persistence, and the Claude Studio v3 visual direction.
