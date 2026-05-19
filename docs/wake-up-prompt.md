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
`ui-v3-product-flow`. Latest milestone: B.6 (real preset preview
thumbnails + bundled Noto Sans TC). Latest validation passed:

- pnpm build: pass
- cargo check (src-tauri): pass
- cargo test (workspace): 74 / 74 pass (44 in lumark-engine + 30 in lumark)
- pnpm check:ui-overflow: clean at 1280x800 and 1440x900

Before changing any code, read in this order:
1. AGENTS.md                              scope and milestone rules
2. docs/v0.1-preview-alpha-freeze.md      state-of-project snapshot
3. docs/usage-guide.md                    user-facing operations
4. docs/handoff-to-codex.md               engineering log
5. docs/ux-review-and-roadmap.md          what to build next
6. docs/watermark-engine-references.md    engine internals
7. docs/manual-qa-image-preview.md        manual QA after engine /
                                          preview / asset-protocol
                                          changes (required, not
                                          optional)

Then run the validation baseline:

   pnpm install --frozen-lockfile
   pnpm build
   cd src-tauri ; cargo check ; cargo test
   cd ..
   pnpm check:ui-overflow

If anything fails, document what broke before changing code.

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
- Inter Variable is embedded at compile time. Noto Sans TC is now
  BUNDLED at src-tauri/resources/fonts/NotoSansTC-Regular.otf (SIL
  OFL v1.1, TC subset, ~5.7 MB; see OFL.txt). The engine still loads
  it at runtime so it can be swapped or overridden. Inter-Bold.ttf
  remains an OPTIONAL drop-in. If a CJK font is needed but missing
  or unreadable, return a clear error — never tofu.
- Do not redesign the UI again. The Claude Studio v3 visual
  direction is accepted. Future UI work is small refinement
  passes only.

DEBUG HINT: when something is wrong with the export, look at the
`pnpm tauri dev` terminal for `[lumark]` log lines. Every export
step logs there with explicit stdout+stderr flush. No lines after
an Export click = JS exception before invoke(); look at DevTools
Console. ABORT lines = output folder problem. FAIL lines = per-
image error. PANIC lines = engine bug worth a fix.

DEFAULT NEXT-STEP OPTIONS:

A. B.7 small UX refinement — the remaining P0/P1 items in
   docs/ux-review-and-roadmap.md after B.5+B.6: drag-to-position in
   the canvas, keyboard shortcuts. Low risk, high perceived polish.
   1–2 days.

B. Release / build hardening — Tauri packaging on Windows and
   macOS, code signing, CI for the validation suite, release notes
   template. Bundle.resources already includes fonts; rest is new.

C. Milestone C planning — invisible watermark LSB embed and
   extract. Requires design first; do NOT start implementation
   without approval.

Confirm with the human which path before opening files. If
unclear, pick Option A.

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
