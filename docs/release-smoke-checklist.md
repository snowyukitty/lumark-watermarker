# Lumark Release Smoke Checklist

Run this checklist for every Windows preview build before sharing an
installer outside the development machine. The September Batch Confidence
checkpoint still needs this desktop acceptance; see the
[current snapshot](v0.1-preview-alpha-freeze.md).

Since `v0.1.0-rc3` the release workflow itself runs `cargo test
--workspace`, `pnpm qa:image`, and `pnpm check:ui-overflow` between
`pnpm wasm:build` and `pnpm tauri build`, so a `v*` tag can no longer
publish an installer from a commit that hasn't passed those gates.
This checklist is therefore focused on the **human-only** checks the
gates can't do: that the installer actually launches, that the app
behaves the way the product rules require (no network / login /
telemetry), and that the export visually matches the preview.

Verify the artifact hashes against the uploaded `Lumark_SHA256SUMS.txt`
before running the smoke. Both files are produced by the same workflow
run, and the workflow throws if the NSIS glob resolves to anything
other than exactly one installer.

## Build

```powershell
pnpm install --frozen-lockfile
pnpm wasm:build
pnpm build
pnpm check:state
pnpm check:parity
cargo test --workspace
pnpm check:ui-overflow
pnpm qa:image
pnpm tauri build --bundles nsis
```

Expected artifacts:

| Artifact | Path |
|---|---|
| Standalone executable | `target/release/lumark.exe` |
| Windows installer | `target/release/bundle/nsis/Lumark_0.1.0_x64-setup.exe` |

Record `Get-FileHash -Algorithm SHA256` for both files.

## Binary Smoke

1. Launch `target/release/lumark.exe`.
2. Confirm the app opens to the empty workbench.
3. Close the app from the window chrome.
4. Confirm no `lumark.exe` process remains.

## Installer Smoke

1. Run the NSIS installer.
2. Launch Lumark from the installed shortcut or install directory.
3. Confirm first launch opens without asking for network, login, or
   telemetry permissions.
4. Uninstall Lumark.
5. Confirm the unsigned-build status is expected. Windows SmartScreen
   warnings are expected until code signing is added.

## Functional Smoke

1. Load one PNG, one JPG, and one WebP.
2. Confirm thumbnails and the canvas preview render through the asset
   protocol.
3. Type Latin text and CJK text; both should render in the live preview.
4. Set rotation to `-25`, opacity to `35`, and position to bottom-right.
5. Export to PNG and open the output. The exported watermark should
   match the preview proportionally.
6. Click Open folder from the Output result card.
7. Confirm no source file or previous output was overwritten. Re-export
   and verify numbered names preserve both outputs.
8. Complete the September logo/profile/cancel/retry checks in
   [manual image QA](manual-qa-image-preview.md).

> **Content-Security-Policy check (load-bearing).** The webview ships
> a locked-down CSP (`app.security.csp` in `tauri.conf.json`). Steps
> 2–3 above are the CSP smoke: if the canvas preview stays blank, the
> WASM engine fails to warm, or thumbnails don't load, open the
> webview devtools console and look for a `Content-Security-Policy`
> violation before assuming a functional regression. The CSP must
> allow `'wasm-unsafe-eval'` (WASM engine), inline styles (React /
> Tailwind), and the `asset:` / `http://asset.localhost` origin
> (cached previews). Any CSP change must be re-smoked here.

## Repeatable Image QA

Run:

```powershell
pnpm qa:image
```

This writes deterministic samples to `target/lumark-release-image-qa/`.
Repeated runs keep earlier outputs and add numbered suffixes; use the
actual paths printed by the command:


- `source-sample.png`
- `latin-rotation-low-opacity.png`
- `cjk-center.jpg`
- `multiline-bottom-right.webp`

Open the folder and inspect the three outputs against the source. This
does not replace the full app-level manual QA checklist, but it catches
engine/export regressions with real PNG/JPG/WebP files and CJK text.

## Optional Font Parity

If testing an `Inter-Bold.ttf` drop-in:

1. Place `Inter-Bold.ttf` in `src-tauri/resources/fonts/` **before launch**.
2. Start Lumark and type Latin watermark text.
3. Confirm export logs include `Inter-Bold.ttf (true bold; mirrored into WASM preview)`.
4. Compare preview and export. Both should use true Inter Bold; if the
   drop-in is absent or invalid, both should fall back to synthetic bold.

The "before launch" step is load-bearing. The WASM live preview reads
the optional bold bytes exactly once during webview bootstrap and
pins them for the session, so a font added mid-session will NOT show
up in the preview until Lumark is restarted — even if the next native
export picks it up (native re-reads the resources folder per
operation). Restarting keeps both paths on the same snapshot, which
is what the WYSIWYG contract relies on.

## Identity

Current Tauri identifier: `com.lumark.desktop`.

Expected cache root on Windows: `%LOCALAPPDATA%\com.lumark.desktop\`.
Old preview-alpha dev caches under `%LOCALAPPDATA%\com.lumark.app\` are
not migrated because cached thumbnails/previews are derived files and
can be regenerated.
