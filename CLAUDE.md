# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What is Lumark?

Lumark (Luma + Mark) is a local-first, privacy-first desktop image watermark tool. Tauri v2 desktop app with a React/TypeScript/Tailwind CSS v4 frontend and a Rust engine. Windows-first, no cloud, no login, no telemetry.

## Build & Dev Commands

```powershell
pnpm install --frozen-lockfile        # install frontend deps
pnpm tauri dev                        # full app (Vite + Tauri, rebuilds Rust on save)
pnpm dev                              # frontend-only dev server (no Tauri shell)
pnpm build                            # tsc + vite build (frontend prod)
pnpm wasm:build                       # rebuild WASM engine after crates/engine changes
pnpm wasm:build:dev                   # WASM debug build (faster, larger)
cargo test --workspace                # all Rust tests (~90)
cargo test -p lumark-engine           # engine crate tests only
pnpm qa:image                         # repeatable image QA (cargo example)
pnpm check:ui-overflow                # headless layout overflow check
pnpm build:exe                        # wasm:build + tauri NSIS installer
```

The dev server binds to `http://127.0.0.1:19993`. This port is set in both `vite.config.ts` and `src-tauri/tauri.conf.json` (`devUrl`) — they must match.

## WASM Build Requirement

After any edit to `crates/engine/` or `crates/engine-wasm/`, run `pnpm wasm:build` before testing in the browser. The WASM artifacts in `src/wasm-engine/` are committed to the repo, so `pnpm tauri dev` works without a WASM rebuild unless engine code changed. First-time WASM setup: `rustup target add wasm32-unknown-unknown && cargo install wasm-pack`.

## Architecture

### Cargo Workspace (4 members)

- **`crates/engine`** — Pure image-processing library. No Tauri, no filesystem in render path. Builds for both native and `wasm32-unknown-unknown`. This is the single source of truth for watermark rendering.
- **`crates/engine-wasm`** — Thin wasm-bindgen wrapper over `engine`. Output lands in `src/wasm-engine/` via `pnpm wasm:build`.
- **`src-tauri`** — Tauri v2 app shell. Rust commands in `src-tauri/src/commands/` handle file I/O, batch export, caching, and bridge the engine to the frontend via IPC.
- **`crates/cli`** — Standalone CLI for batch watermarking (uses the same engine crate).

### WYSIWYG Contract (critical — read `docs/wysiwyg-contract.md`)

Both the live editor preview and final export call the **same** `engine::visible::render` function with the same `VisibleConfig`:

- **Preview path:** engine compiled to WASM, called from `PreviewCanvas.tsx` via Canvas2D. Zero IPC, 15–40 ms per render. Renders at ≤1000 px short edge.
- **Export path:** engine compiled natively, called from Tauri commands (`batch.rs`). Renders at full source resolution.

**Do NOT reintroduce a CSS overlay watermark renderer.** The project iterated nine architectural versions (B.7 through B.8) to arrive at single-renderer WASM. CSS overlays cause parity bugs.

### Frontend (React + Zustand + Tailwind v4)

- **State:** Single Zustand store in `src/lib/store.ts` with `persist` middleware to localStorage. Persisted: settings, watermark configs, token values, recent files. Transient: images, export run, UI panel state.
- **Tauri IPC:** All `invoke()` calls wrapped in `src/lib/tauri.ts`.
- **WASM bridge:** `src/lib/wasmEngine.ts` — lazy-loads WASM module once, exposes `renderWatermarkInWasm()` and `computeWatermarkBbox()`.
- **i18n:** Lightweight dictionary in `src/lib/i18n.ts`. Four locales: `en`, `ja`, `zh-TW`, `zh-CN`. Every user-visible string must be translated in all four.
- **Layout:** `AppShell.tsx` switches between Workspace (editor), Presets, Output, and Settings panels via `sidebarPanel` state. When images are loaded, the editor shows a thumbnail strip + `PreviewCanvas` + `Inspector` sidebar.

### Engine Conventions

- Font sizes and margins are specified at `REFERENCE_EDGE = 1000` (the short edge) and scaled proportionally via `scale_to_image()`. No absolute pixel values.
- `WatermarkPosition` is either a 9-grid anchor (kebab-case string) or `Custom { x, y }` (fractional 0–1). Serde representation must match between Rust and TypeScript (`src/lib/types.ts`).
- `export.rs` is `#[cfg(not(target_arch = "wasm32"))]` — it uses `std::fs` and is excluded from the WASM build.
- Inter Variable (Latin) is embedded at compile time. Noto Sans TC (CJK) is bundled in `src-tauri/resources/fonts/`. Inter Bold is an optional runtime drop-in.

## Product Rules

- **Local-first:** no cloud upload, no login, no telemetry, ever.
- **No fake success states.** Disabled features look disabled and say why.
- **`imagePath` is the source of truth** — Tauri commands take filesystem paths, not opaque IDs. The webview never sees full-resolution image bytes.
- **`visibleMarkText` and `hiddenMarkText` are separate** — never auto-derived from each other.
- **Asset protocol scope:** The webview only loads files via the Tauri asset protocol scoped to `$APPCACHE/**`, `$APPDATA/**`, `$APPLOCALDATA/**`. Never feed an arbitrary user path into `convertFileSrc`.

## Validation Before Merging

```powershell
pnpm wasm:build
pnpm build
cargo test --workspace
pnpm check:ui-overflow
pnpm qa:image
```

After any change to the engine, WASM preview, or asset protocol, also run the manual QA in `docs/manual-qa-image-preview.md`.

## Key Documentation

| File | When to read |
|---|---|
| `docs/wysiwyg-contract.md` | Before touching `PreviewCanvas.tsx` or `crates/engine/` |
| `docs/usage-guide.md` | Before touching UI flows |
| `docs/watermark-engine-references.md` | Before touching the visible-watermark engine |
| `docs/manual-qa-image-preview.md` | After any engine or preview change |
| `docs/ux-review-and-roadmap.md` | To see what to build next |
| `AGENTS.md` | Full milestone history and product rules |
