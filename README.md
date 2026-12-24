# Lumark

**Lumark = Luma + Mark.** A local-first, privacy-first desktop
watermark studio.

Everything runs on your machine: no cloud upload, no account, no
telemetry, no network calls at all. Built with Tauri v2, React,
TypeScript, Tailwind CSS v4, and a Rust image engine that renders the
**same pixels** in the live preview (via WebAssembly) and in the final
export (native code) — what you see is what you export.

![Lumark empty workbench](docs/screenshots/ui-v3-empty-1280x800.png)

> **Status: v0.1 preview-alpha.** Windows-first. Feature-complete for
> the v0.1 scope and validated by automated Rust and frontend tests plus CI, but
> installers are unsigned and macOS/Linux packaging is untested.
> Maintained as a personal project — issues are welcome, response
> times are best-effort.

---

## Features

### Watermarking

- **Text watermark** — multi-line text, proportional font size,
  colour + opacity, rotation with snap, independent stroke/outline
  (width, colour, opacity), and a curated 16-swatch palette with
  recent-colour history. English, Japanese, Traditional and Simplified
  Chinese are built in.
- **Light or dark, automatically** — each picture in a batch gets the
  ink that reads best where the mark sits, with a soft edge only where
  the background is busy.
- **Looks** — Signature, Quiet, Centered, Pattern and Red stamp, shown
  on your own picture and applied with one click.
- **Image / logo overlay** — stamp a PNG or WebP logo or signature
  with its own scale, opacity, position, and margin.
- **Tile mode** — repeat the text watermark across the whole image
  with configurable spacing, the classic "confidential document"
  pattern.
- **Invisible watermark (LSB steganography)** — embed a hidden text
  message into pixel data (PNG output only, because lossy formats
  destroy it), and extract it back out later. Honest about its
  limits: the UI tells you it will not survive JPEG re-encoding.
- **Positioning** — 9-grid anchors, free drag-to-position on the
  canvas, snap guides at thirds and golden-ratio lines, and a
  bounding-box overlay with handles.

### Workflow

- **True WYSIWYG preview** — the editor preview calls the identical
  Rust render function as the export, compiled to WASM and drawn on
  Canvas2D. One renderer, zero drift. Typical re-render: 15–40 ms.
- **Batch export** — PNG (lossless), JPG (quality slider),
  WebP (lossless), or single-page **PDF** per image. Per-image
  progress and per-image results, plus a file-size estimate before
  you run. Output filenames are timestamped and the exporter
  **never overwrites your source file**.
- **Presets + tokens** — seven built-in templates (Verification /
  Protection / Social) parameterised by `{purpose}` `{platform}`
  `{name}` `{handle}` `{date}`, live preview chips, and
  save-your-own presets.
- **Watermark profiles** — save/load the full watermark setup as a
  portable `.lumark` JSON file.
- **Per-image overrides** — tweak individual images inside a batch
  without losing the shared config; multi-select in the thumbnail
  strip.
- **Four-language UI** — English / 日本語 / 繁體中文 / 简体中文,
  auto-detected from the OS on first launch.
- **Quality-of-life** — dark/light theme, collapsible thumbnail
  strip, canvas colour pipette, recent files, reveal-in-OS, state
  persistence with a one-click reset.

### CLI

`crates/cli` builds a standalone `lumark` binary that drives the same
engine for scripted batch work:

```
lumark --overlay logo.png --text "© 2026" input/*.jpg
lumark --text SAMPLE --tile --rotation -30 -f pdf photos/*.png
lumark --hidden-text "ID:12345" --text DRAFT photo.png
```

## What doesn't work yet

- ❌ EXIF preservation — exports are re-encoded and metadata is
  stripped (see the privacy note below; this is deliberate for now).
- ❌ WebP lossy encoding — the `image` crate is lossless-only, so the
  quality slider is disabled for WebP.
- ❌ Korean and emoji — no bundled font has them. Lumark names the
  characters it cannot draw and refuses to export empty boxes.
- ❌ A choice of font or weight — Latin marks use Inter Semi Bold.
- ❌ Signed / notarized builds — the Windows NSIS installer is
  automated but unsigned; macOS packaging is untested.
- ❌ Auto-update — by design. Lumark never phones home; get new
  versions the same way you got the first one.

## Privacy

Lumark is built so that it *cannot* leak your images:

- **No network code exists** in the app — the Rust side has no HTTP
  client and the frontend only fetches from the local asset protocol.
- Full-resolution image bytes never enter the webview; only
  downscaled preview JPGs cached under the app's own cache folder.
- Settings, watermark configs, and recent-file *paths* persist in
  local storage on your machine — nothing else, nowhere else.
- Exports are freshly re-encoded, so source EXIF (GPS position,
  camera serial, etc.) does **not** travel with the watermarked copy.

Details, storage locations, and how to wipe everything:
[`PRIVACY.md`](PRIVACY.md).

## Getting started (from source)

Prerequisites: [Node.js 22+](https://nodejs.org),
[pnpm](https://pnpm.io) (repo pins `10.6.3` via `packageManager`),
a stable [Rust toolchain](https://rustup.rs), and for engine work the
WASM tooling: `rustup target add wasm32-unknown-unknown` and
`cargo install wasm-pack`.

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev                      # full desktop app, rebuilds Rust on save
```

The dev server binds to `http://127.0.0.1:19993`. If that port is
reserved on your machine (check
`netsh interface ipv4 show excludedportrange protocol=tcp` on
Windows), change it in **both** `vite.config.ts` and
`src-tauri/tauri.conf.json` (`devUrl`) — they must match.

The WASM engine artifacts in `src/wasm-engine/` are committed, so the
app runs without a WASM toolchain until you edit `crates/engine*` —
then run `pnpm wasm:build` before testing.

For everyday usage — loading images, presets, exporting — see
[`docs/usage-guide.md`](docs/usage-guide.md).

## Build a Windows installer

```powershell
pnpm build:exe
```

Runs `wasm:build` + `tauri build --bundles nsis`, then prints the
absolute path and SHA-256 of
`target/release/bundle/nsis/Lumark_X.Y.Z_x64-setup.exe` (~15 MiB,
unsigned). Tagged `v*` pushes produce the same artifact in CI via
`.github/workflows/release-windows.yml`, with the full validation
gate in front of it.

## Validate

```powershell
pnpm wasm:build
pnpm build
cargo test --workspace
pnpm check:parity                 # preview and export are byte-identical
pnpm test                         # frontend
pnpm qa:image                     # repeatable engine output QA
pnpm check:ui-overflow            # headless layout check
```

Manual visual QA lives in
[`docs/manual-qa-image-preview.md`](docs/manual-qa-image-preview.md)
— required after any change to the engine, the WASM preview, or the
asset protocol.

## Fonts

All fonts are embedded in the engine at compile time and licensed
under the SIL OFL 1.1:

- **Inter Variable** for Latin, from `public/fonts/`, drawn at weight 600.
- **Noto Sans TC** (≈5.7 MB) for Chinese and Japanese, from
  `src-tauri/resources/fonts/`.
- **Lumark Supplement JP / SC** (≈0.6 MB), the Japanese and Simplified
  Chinese characters that Noto Sans TC lacks, made from Noto Sans JP and
  SC by `scripts/build-cjk-supplement.py`.
- **`Inter-Bold.ttf`** is an optional drop-in for heavier Latin marks.

Third-party license inventory: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Architecture in one paragraph

A Cargo workspace with a pure image-processing crate
(`crates/engine`) at the centre — no Tauri, no filesystem in the
render path. The Tauri shell (`src-tauri`) calls it natively for
export; the webview calls the same crate compiled to WASM
(`crates/engine-wasm`) for the live preview; `crates/cli` wraps it
for the terminal. The React frontend keeps all state in one Zustand
store. The full story, including why every CSS-overlay preview
approach was rejected, is in
[`docs/wysiwyg-contract.md`](docs/wysiwyg-contract.md).

## Documentation map

| File | Read when |
|---|---|
| `docs/usage-guide.md` | You're using the app. |
| `docs/wysiwyg-contract.md` | You're touching the preview or engine. |
| `docs/watermark-engine-references.md` | You're touching the visible-watermark engine. |
| `docs/manual-qa-image-preview.md` | You changed engine / preview / asset protocol. |
| `docs/release-smoke-checklist.md` | You're producing or checking an installer. |
| `docs/releases/v0.1.0-rc3.md` | Latest RC notes and known issues. |
| `AGENTS.md` | You're an AI agent picking up this repo. |
| `docs/archive/` | Historical design and milestone docs. |

## Contributing & support

This is a personal project in preview-alpha. Bug reports with the
`[lumark]` terminal log lines attached are genuinely useful; small
focused PRs are welcome, but please open an issue first for anything
larger. Security reports: see [`SECURITY.md`](SECURITY.md).

## Project conventions

- **No fake success states.** Disabled features look disabled and say
  why.
- **`visibleMarkText` and `hiddenMarkText` stay separate** — never
  auto-derived from each other.
- **`imagePath` is the source of truth** — Tauri commands take
  filesystem paths; the webview never sees full-resolution bytes.
- **One renderer.** Do not reintroduce a CSS overlay preview; read
  `docs/wysiwyg-contract.md` for the nine-iteration history behind
  this rule.

## License

Lumark is released under the [MIT License](LICENSE). Bundled fonts are
separately licensed under the SIL Open Font License 1.1 — see
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for the full
third-party inventory.

---

Local. Honest. Calm.
