# Lumark

**Lumark = Luma + Mark.**

A local-first, privacy-first desktop watermark tool for Windows
first and macOS later. Built with Tauri v2, React, TypeScript,
Tailwind CSS v4, Rust, and pnpm.

> **v0.1 preview-alpha + bug-fix series.**
> Visible-watermark export is real and works (PNG / JPG / WebP).
> Invisible watermark is intentionally not implemented yet.
> Nothing is uploaded, no account is needed, no telemetry is sent.

---

## Try it

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

The dev server binds to `http://127.0.0.1:19993`. The "1993" suffix
keeps the original Lumark port intent while sitting well above the
low TCP ranges Windows tends to reserve (Hyper-V / WSL can grow the
exclusion window past 2048, which swallowed the previous 1993). If
19993 is also reserved on your box, check
`netsh interface ipv4 show excludedportrange protocol=tcp` and pick
a free high port — the dev port lives in `vite.config.ts` and
`src-tauri/tauri.conf.json` (`devUrl`) and must match.

For everyday operation — loading images, picking presets, configuring
the watermark, exporting, settings — read **`docs/usage-guide.md`**.

---

## What works

- **Local image loading** — file picker + native drag-and-drop.
  Cached thumbnail + 2000-px preview JPG live in
  `$APPCACHE/com.lumark.desktop/`. Full-resolution originals never reach
  the webview.
- **Visible watermark editor** — text, font size (proportional),
  colour, opacity, rotation, 9-grid position, margin, plus an
  optional **text stroke / outline** (independent width / colour /
  opacity). Multi-line text supported. The editor preview uses the
  same Rust engine as export, compiled to WASM and rendered into
  Canvas2D, so there is no CSS overlay or second renderer to drift
  from.
- **Drag-to-position on the preview canvas** — click-and-drag
  anywhere on the canvas to move the watermark; click any 9-grid
  cell to snap back to a preset anchor.
- **Curated 16-swatch palette** under both fill and stroke colour
  pickers (6 watermark neutrals + 10 muted accents).
- **Collapsible thumbnail strip** — fold the left rail to a thin
  thumbnails-only column when you want more canvas room. State
  persists.
- **Real export to disk** — PNG (lossless), JPG (quality slider),
  WebP (lossless-only). Batch with per-image progress and per-image
  result reporting. Honest filename rules, never overwrites the
  source.
- **Presets + tokens** — seven built-in templates spanning
  Verification / Protection / Social, parameterised by
  `{purpose}` `{platform}` `{name}` `{handle}` `{date}`.
- **Four-language UI** — English / 日本語 / 繁體中文 / 简体中文,
  auto-detected from your OS on first launch.
- **State persistence** — theme, language, output folder, watermark
  config, tokens, and recent files all survive a restart via
  `localStorage`. One-click reset on the Settings page.
- **Reveal-in-OS** — buttons next to the destination and in the
  export results card open the folder in your platform's file
  manager.
- **Honest diagnostics** — every export run logs `[lumark]` lines
  to the `pnpm tauri dev` terminal. No silent failures.

## What doesn't work yet

- ❌ Real invisible watermark embed / extract (Milestone C).
- ❌ EXIF preservation.
- ❌ Image / logo watermark (text only).
- ❌ Tile / diagonal repeat mode.
- ❌ Save / load custom watermark profiles as JSON.
- ❌ CLI mode.
- ❌ Signed builds / notarized releases.

See `docs/ux-review-and-roadmap.md` for the prioritised list of next
steps.

## Fonts

Inter Variable (Latin) is embedded at compile time. The
Traditional-Chinese subset of Noto Sans TC is **bundled** in
`src-tauri/resources/fonts/NotoSansTC-Regular.otf` under the SIL
Open Font License v1.1 (see `OFL.txt`) so CJK text renders out of
the box. One optional runtime drop-in:

| File | What you gain |
|---|---|
| `Inter-Bold.ttf` | Optional true bold for both native export and WASM preview. Without it, both paths use synthetic bold (2-pass +1-px offset over Inter Regular). |

You can also replace `NotoSansTC-Regular.otf` with a different CJK
font using the same filename. Drop the file, restart `pnpm tauri
dev`, done. Download links + override details in
`src-tauri/resources/fonts/README.md`.

---

## Validate

```powershell
pnpm wasm:build
pnpm build
cargo test --workspace            # 83 / 83
pnpm check:ui-overflow
pnpm qa:image
```

Manual QA (loaded-editor + export visual fidelity) lives in
`docs/manual-qa-image-preview.md` — required after any change to the
engine, the WASM/Canvas preview, or the asset protocol.

## Build a Windows installer

```powershell
pnpm build:exe
```

Runs `wasm:build` + `tauri build --bundles nsis`, then prints the
absolute path and SHA-256 of the resulting installer at
`target/release/bundle/nsis/Lumark_X.Y.Z_x64-setup.exe` (~15 MiB,
unsigned).

For CI snapshots without doing the work locally: push to
`ui-v3-product-flow` and download
`lumark-windows-snapshot-<short-sha>` from the Actions run
(`.github/workflows/windows-snapshot.yml`, 14-day retention). For
official RC / final releases, tag `v*` and
`.github/workflows/release-windows.yml` produces a validated
artifact.

---

## Documentation map

| File | Read when |
|---|---|
| `docs/usage-guide.md` | You're using the app. |
| `docs/v0.1-preview-alpha-freeze.md` | You want a single-page snapshot of project state. |
| `docs/wake-up-prompt.md` | You're opening a fresh Claude Code / Codex session. |
| `AGENTS.md` | You're an AI agent picking up this repo. |
| `docs/handoff-to-codex.md` | You want the full engineering log. |
| `docs/ux-review-and-roadmap.md` | You want to know what to build next. |
| `docs/watermark-engine-references.md` | You're touching the visible-watermark engine. |
| `docs/manual-qa-image-preview.md` | You changed anything in the engine or preview. |
| `docs/release-smoke-checklist.md` | You're producing or checking a Windows installer. |
| `docs/releases/v0.1.0-rc3.md` | You need the latest RC notes, hashes, and known issues. (RC1 / RC2 are archived under `docs/archive/releases/`.) |
| `.github/workflows/release-windows.yml` | You need the unsigned Windows artifact build path for future tags / manual dispatch. |
| `.github/workflows/windows-snapshot.yml` | You want the per-push snapshot installer build path. |
| `docs/ui-redesign-history.md` | You want the visual direction history. |
| `docs/archive/` | Historical per-iteration UI design docs. |

---

## Project conventions

- **No fake success states.** Disabled features look disabled and say
  why.
- **`visibleMarkText` and `hiddenMarkText` stay separate** — never
  mixed, never auto-derived from each other.
- **`imagePath` is the source of truth** — Tauri commands always take
  paths, never opaque IDs. The webview never sees full-resolution
  bytes.
- **The Claude Studio v3 visual direction is accepted.** No more
  broad redesigns; small refinement passes only.
- **Tag `v0.1-preview-alpha` (commit `df8a502`)** marks the initial
  freeze. Everything since is bug-fix-and-polish on top, on branch
  `ui-v3-product-flow`; use `git log -1 --oneline` for the current
  bug-fix tip.

Local. Honest. Calm.
