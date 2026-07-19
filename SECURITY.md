# Security Policy

## Supported versions

Lumark is in **v0.1 preview-alpha**. Only the latest release/tag
receives fixes; there are no backports. Response times are
best-effort — this is a personal project.

## Reporting a vulnerability

Please report suspected vulnerabilities **privately** via GitHub's
private vulnerability reporting on this repository ("Security" tab →
"Report a vulnerability"). Do not open a public issue for anything
you believe is exploitable.

Useful details: affected version/commit, reproduction steps (a
malformed input file is fine — never include personal images), and
what impact you observed.

## Threat model notes

Lumark's attack surface is deliberately small:

- **No network.** The app makes no network calls, has no update
  channel, and exposes no listener beyond the localhost Vite dev
  server used during development only.
- **Untrusted input = image files.** Decoding is delegated to the
  Rust `image` crate. Malformed or hostile image files are the main
  parsing surface (decompression bombs / resource exhaustion
  included). The batch pipeline catches panics per run and reports
  failures per image instead of crashing silently.
- **Filesystem writes** go only to the user-chosen output directory
  and the app cache directory. The exporter never overwrites the
  source file.
- **Webview isolation.** Full-resolution images never enter the
  webview; the Tauri asset protocol is scoped to the app's own
  cache/data directories, and the only Tauri capabilities granted
  are file-open/save dialogs and window-title changes.

### Hardening status (v0.1)

- **Content-Security-Policy is configured** (`app.security.csp` in
  `tauri.conf.json`). It is `default-src 'self'` with only the
  exceptions the app actually needs: `'wasm-unsafe-eval'` for the WASM
  render engine, inline styles for React/Tailwind, the `asset:` /
  `http://asset.localhost` origin for cached previews, and the Tauri
  `ipc:` origin. `object-src`, `frame-ancestors`, and `form-action`
  are denied. Any CSP change is re-verified via the Functional Smoke
  in `docs/release-smoke-checklist.md`.
- Installers are **unsigned**. Verify the SHA-256 published with each
  release before running an installer you did not build yourself.
  macOS/Linux packaging is untested; code signing / notarization is
  planned but not implemented.
