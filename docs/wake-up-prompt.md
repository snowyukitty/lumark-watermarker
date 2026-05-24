# Lumark — Wake-Up Prompt

Paste the **fenced block** below as the first message to a fresh
Claude Code or Codex session opened in this repository. It is
self-contained: the receiving model does not need any chat history
from the previous session.

The block restates the few hard product rules so a misaligned agent
fails fast rather than drifting into cloud / login / fake-success
territory.

---

```text
You are continuing the Lumark v0.1 project.

Lumark = Luma + Mark. A local-first, privacy-first desktop
watermark tool built with Tauri v2, React, TypeScript, Tailwind
CSS v4, Rust, and pnpm.

The repo is at the v0.1 preview-alpha + bug-fix-and-polish state.
The freeze tag `v0.1-preview-alpha` is at commit df8a502 (initial
freeze) and later work is bug-fix-and-polish on top, on branch
`ui-v3-product-flow`. Latest milestones in order:
B.8 (WASM engine in webview — pixel-perfect WYSIWYG, single
renderer), Windows release-candidate hardening (`v0.1.0-rc3` at
`8e4600a`), B.9 UX polish pass — collapsible thumbnail strip,
free drag-to-position (new `WatermarkPosition::Custom { x, y }`
engine variant), text stroke (independent width / colour /
opacity), 16-swatch curated palette, inline output-folder picker,
default-dark theme on first launch, author/publisher metadata =
`snowy_smile`. Plus build automation (`pnpm build:exe` for local
one-shot, `.github/workflows/windows-snapshot.yml` for per-push CI
installer artifacts). Then **B.10 honest cleanup** at `cf6befe`
— bug bundle (Toast color tokens, AppErrorBoundary persist key,
Workspace nested button, clearImages confirm, load_images skipped
files toast), finished the PNG-force removal, deleted 4 dead
Tauri/UI files + dead IPC wrappers (−467 lines). **B.10.1
preview drag + shortcuts** at `449c018` — 8-px drag threshold,
rAF coalesce for the WASM render, keyboard-shortcut help in
Settings. **B.11 UI elegance** at `0ab91b7` — spring-based
motion tokens, sidebar rail indicator animation + press scale,
tooltip pop animation, button press feedback (scale 0.97),
glass-panel backdrop-blur on Inspector/TaskBar, page-enter
transitions, enhanced canvas shadow + scale-in, position grid
bounce feedback, thumbnail nudge, switch spring easing, slider
thumb glow ring; all reduced-motion compliant. **B.12 license +
cache + folder import** at `0302b4a` — OSS licenses section in
Settings (SIL OFL v1.1 for Noto Sans TC, collapsible, 4 locales),
cache management (file count + size display, open folder, clear
with confirmation), folder drag-to-import (Rust `load_images`
recursively walks directories for supported extensions). **B.13
precision placement + eyedropper** at `6149bb2` — undo ring buffer
for Custom anchor (Cmd/Ctrl+Z, last 8 positions), Alt+Arrow
keyboard nudge (0.5% / 3% with Shift), EyeDropper API pipette
button on both fill and stroke color fields.

The release workflow runs the same validation gates as `ci.yml`
before bundling — so any tag that produces a Windows installer has
cleared `cargo test --workspace`, `pnpm qa:image`, and
`pnpm check:ui-overflow`. Latest validation passed:

- pnpm install --frozen-lockfile: pass
- pnpm wasm:build: pass
- pnpm build: pass
- cargo test --workspace: 75 / 75 pass (was 83 pre-B.10; -8 = the
  deleted live_preview cache-key tests)
- pnpm qa:image: pass
- pnpm check:ui-overflow: clean at 1280x800 and 1440x900
- pnpm tauri build --bundles nsis: last verified 15.3 MiB on rc3
- GitHub Actions CI on ui-v3-product-flow: pass
- B.11–B.13 validated: `pnpm build` clean, `cargo test --workspace`
  75/75, `pnpm check:ui-overflow` clean at both resolutions

Project is now a Cargo workspace:

   /              workspace root (Cargo.toml + Cargo.lock)
   /crates/engine        pure watermark engine, dual-target (native + wasm32)
   /crates/engine-wasm   thin wasm-bindgen wrapper
   /src-tauri            Tauri 2 backend; depends on lumark-engine
   /src                  React frontend; imports the WASM module
   /src/wasm-engine      wasm-pack output (committed to repo)

Before changing any code, read in this order:
1. AGENTS.md                              scope and milestone rules
2. docs/v0.1-preview-alpha-freeze.md      state-of-project snapshot
3. docs/wysiwyg-contract.md               REQUIRED before touching
                                          PreviewCanvas.tsx or
                                          crates/engine/. Documents
                                          the architecture history
                                          and why pre-B.8 approaches
                                          were each rejected. Do not
                                          re-introduce a CSS overlay
                                          watermark renderer.
4. docs/session-2026-05-19-retrospective.md  failure + success
                                          notes from the prior
                                          session (architecture loop,
                                          tainted canvas, etc.)
5. docs/usage-guide.md                    user-facing operations
6. docs/handoff-to-codex.md               engineering log
7. docs/ux-review-and-roadmap.md          what to build next
8. docs/watermark-engine-references.md    engine internals
9. docs/manual-qa-image-preview.md        manual QA after engine /
                                          preview / asset-protocol
                                          changes (required, not
                                          optional)

Then run the validation baseline:

   pnpm install --frozen-lockfile
   pnpm wasm:build
   pnpm build
   cargo test --workspace
   pnpm qa:image
   pnpm check:ui-overflow

If anything fails, document what broke before changing code.

To build a fresh installer locally (rebuild WASM, run release
build, package NSIS, print final path + SHA-256):

   pnpm build:exe

To get a snapshot installer from CI without doing the work
locally: push to `ui-v3-product-flow` and download
`lumark-windows-snapshot-<short-sha>` from the Actions run.

First-time setup (only needed if `src/wasm-engine/` is missing
or you plan to rebuild it):

   rustup target add wasm32-unknown-unknown
   cargo install wasm-pack

The WASM artifacts in `src/wasm-engine/` are committed (6.5 MB
binary) so cloning + `pnpm install` + `pnpm tauri dev` is enough
to run. If you edit `crates/engine/`, run `pnpm wasm:build` to
refresh the WASM bundle — otherwise the editor's live preview
will show stale engine behaviour while native tests pass.

HARD PRODUCT RULES — do not violate without explicit human
approval:

- Local-first. No cloud upload. No login. No telemetry.
- No fake success states. Honest disabled states for unfinished
  features.
- Store image paths and metadata, not full-resolution base64.
- Keep visibleMarkText and hiddenMarkText separate.
- Tauri commands accept imagePath, not imageId.
- Invisible watermark stays configuration-only until Milestone C
  is explicitly approved and started.
- EXIF preservation stays disabled in v0.1.
- WebP stays lossless-only via the image crate.
- The webview only loads files through the Tauri asset protocol
  scoped to $APPCACHE / $APPDATA / $APPLOCALDATA. NEVER feed an
  arbitrary user path into convertFileSrc.
- Inter Variable is embedded at compile time. Noto Sans TC is
  BUNDLED at src-tauri/resources/fonts/NotoSansTC-Regular.otf (SIL
  OFL v1.1, TC subset, ~5.7 MB; see OFL.txt). The engine still
  loads it at runtime so it can be swapped or overridden.
  Inter-Bold.ttf remains an OPTIONAL drop-in. Native export loads it
  directly; the WASM preview receives the same validated bytes once at
  startup via `load_optional_latin_bold_font`, so true-bold and
  synthetic-bold paths stay matched. If a CJK font is needed but
  missing or unreadable, return a clear error — never tofu.
- Do not redesign the UI again. The Claude Studio v3 visual
  direction is accepted. Future UI work is small refinement
  passes only.
- WYSIWYG architecture is settled: single renderer (Rust engine
  in WASM for preview, same Rust engine native for export). Do
  NOT re-introduce a CSS overlay or any second render path.
  Subpixel rasterizer drift is solved by construction. See
  docs/wysiwyg-contract.md.
- Dev port is 19993, not 1993. Windows excluded port ranges grew
  to swallow 1993 on the maintainer's machine. If 19993 also
  EACCESes on a fresh box: `netsh interface ipv4 show
  excludedportrange protocol=tcp` and pick a free high port.

DEBUG HINT: when something is wrong with the export, look at the
`pnpm tauri dev` terminal for `[lumark]` log lines. Every export
step logs there with explicit stdout+stderr flush. No lines after
an Export click = JS exception before invoke(); look at DevTools
Console. ABORT lines = output folder problem. FAIL lines = per-
image error. PANIC lines = engine bug worth a fix.

DEFAULT NEXT-STEP OPTIONS:

A. B.10.2 precision-placement bundle (recommended). The drag-to-
   position story landed in B.9 / B.10.1 but is still missing
   undo, keyboard nudge, and a watermark hover bbox. From
   docs/ux-review-and-roadmap.md §3.F Bundle 1:
   - U2 — undo Custom anchor (Cmd/Ctrl+Z, ring buffer of last ~5
     positions; pure frontend).
   - U14 — Alt/Shift+arrow keyboard nudge of Custom anchor (pure
     frontend; ~30 lines).
   - U3 — watermark bbox hover handle. Needs the engine to expose
     a `compute_watermark_bbox` WASM export; remember to run
     `pnpm wasm:build` after the engine edit (the editor preview
     will lie otherwise).

   Smaller scope: U2 + U14 only (no engine change).

A'. B.10.3 license + cache hygiene (Bundle 2). U13 OSS licenses
    page (SIL OFL compliance for the bundled Noto Sans TC),
    U9 open/clear cache folder, U7 folder drag-to-import. No
    engine change.

A''. B.10.4 color picker polish (Bundle 3). U5 eyedropper, recent
     colors memory. Pure frontend.

B. Remaining release hardening — code signing, macOS packaging /
   notarization, and human installer smoke before sharing a build.
   Windows NSIS packaging, CI, snapshot artifacts on every push,
   release notes, and unsigned artifact upload workflow are
   already in place.

C. Milestone C planning — invisible watermark LSB embed and
   extract. Requires design first; do NOT start implementation
   without approval.

See `docs/ux-review-and-roadmap.md` §3.E (just shipped) and §3.F
(next-bundle candidates with file paths + sizing) before opening
files. If unclear, pick Option A (or A' / A''); confirm with the
human which sub-bundle first.

WHEN YOU ARE DONE:

- Commit on `ui-v3-product-flow`. Do not merge to master without
  human sign-off.
- Push.
- Report:
  - branch and commit hash
  - validation results
  - files changed
  - whether Milestone C was touched (it must not be unless
    approved)
  - whether crates/engine/ was changed AND whether you ran
    pnpm wasm:build to refresh the WASM bundle
  - one paragraph on the next reasonable step
```

---

## Notes for the human pasting this

- The block above is intentionally **paste-friendly**. No
  formatting tricks the receiving model has to parse.
- It locks in branch (`ui-v3-product-flow`) and freeze tag
  (`v0.1-preview-alpha` at `df8a502`) so a fresh agent can verify
  it's on the expected commit before doing anything.
- It enumerates the hard product rules so a misaligned agent
  fails fast rather than slowly drifting.
- If you want the next session to go straight into Option B
  (release hardening) or Option C (Milestone C), add one line at
  the bottom: `Pick Option B.` or `Pick Option C.`

## When to update this prompt

Refresh this file (and the freeze doc) whenever:

- A new bug-fix or feature commit lands that future sessions need
  to know about.
- A milestone status changes (e.g. Milestone C ships).
- A new hard product rule is added.
- A doc in the "read in this order" list is renamed, moved, or
  removed.

Do **not** update for routine refactors. Update for material
changes only.
