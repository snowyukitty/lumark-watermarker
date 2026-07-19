# Session retrospective — 2026-05-19

Single long session. Began with a wake-up on B.5 (Presets
documentation pass shipped) and finished on B.8 (WASM engine in
webview) + a small polish bundle (filename timestamps, export
toast, loading skeleton).

The point of this file is so the next agent / future-snowy /
external reader can see **what went wrong, what went right, and
why each architectural pivot happened** — without rereading
every commit. Failures are honest; successes are not
embellished. Both matter.

## Commit chronology

| Commit | What | Why |
|---|---|---|
| `3babcbc` | B.6 real preset preview thumbnails + bundled NotoSansTC | Roadmap A3 (preset previews) + bundle CJK font so previews work out of the box. |
| `09c0c50` | docs: clarify B.6 honesty-check is compile-time-guarded | Discovered `bundle.resources` validates resource paths at compile time; updated the manual-QA P4 step. |
| `4e87676` | dev: move Vite + Tauri dev port 1993 → 19993 | Windows excluded TCP range had grown to cover 1993; moved to a 5-digit port. |
| `2b5f76e` | fix: WYSIWYG broken — CSS preview wrapped, Rust engine never did | Two specific mismatches: CSS `pre-line` + `maxWidth` word-wrapped; Rust `.max(0)` clamped overflow origin. |
| `931c4fb` | fix: WYSIWYG audit — line-height + per-line align mismatches | Systematic property audit found two more: `lineHeight: 1.2` vs Rust's 1.0; `textAlign: center` uniformly vs Rust's per-anchor. |
| `79eb8fa` | B.7 pure Rust render via IPC | Tried to guarantee WYSIWYG by killing the CSS overlay entirely. **Bad call** — IPC latency made the editor feel unusable. |
| `9de6342` | B.7.1 hybrid (CSS overlay + Rust render swap) | Tried to mask IPC latency with a CSS overlay during interaction. **Also bad** — the visual swap between rasterizers was perceptible (a visible "flicker"). |
| `1d06d76` | B.7.2 optimized pure Rust + 50 ms debounce | Tried to make the Rust path fast enough to skip the CSS overlay. **Also bad** — even ~100 ms felt laggy during slider drag. |
| `48da496` | B.7.3 stabilization (CSS overlay only) | Honest fallback so the user could keep editing while I built B.8. WYSIWYG temporarily relaxed to "very close, not pixel-perfect". |
| `a9df14e` | B.8 WASM engine in webview | **The actually correct architecture.** Engine extracted to `crates/engine`, compiled to both native and wasm32. Editor uses Canvas2D + WASM. No IPC, no CSS overlay, true single renderer. |
| `7cc9a85` | fix(preview): B.8 tainted canvas | Forgot that `<img>` + `getImageData` taints the destination canvas under cross-origin. Switched to `fetch` + `createImageBitmap`. |
| `aa7680f` | polish: filename timestamps, export toast, loading skeleton | The three follow-ups the user asked for once B.8 stabilised. |

## What went wrong

### 1. Reactive patching instead of systematic auditing

Multiple WYSIWYG mismatch bugs shipped because the "contract"
between the CSS preview and the Rust engine was only ever
documented for the *symptoms that had been observed*, not as
an exhaustive enumeration of every visible degree of freedom.

When the user reported inconsistent text sizes, we fixed size scaling
(B.3a) and called it done. When they reported inconsistent wrapping,
we fixed wrap (`2b5f76e`). When they pushed back on the
*process*, we did the systematic audit (`931c4fb`) and found
**two more** mismatches that had been silently shipping for
weeks. Even that audit didn't go deep enough — sub-pixel
rasterizer differences (Skia vs ab_glyph) remained, which is
what the next two iterations tried and failed to mask.

**Lesson:** when a contract spans two implementations, document
**every** property up-front, not just the ones a user has
complained about. `docs/wysiwyg-contract.md` now exists as
that systematic reference.

### 2. Three wrong architectures before the right one

B.7 (pure Rust IPC), B.7.1 (hybrid), B.7.2 (optimized Rust
IPC) all failed the user's requirements. Each was "correct" for
some subset (B.7 = WYSIWYG ✓ but laggy ✗; B.7.1 = responsive
during edit ✓ but visible swap ✗; B.7.2 = both close but still
laggy ✗) and none could satisfy all three of:
**visible-during-drag + WYSIWYG + smoothness**.

Only B.8 (WASM in webview) hits all three. The user told me
*twice* before I went there that the answer was a foundation
rebuild ("study the good repos on GitHub / rebuild the foundation").
I should have followed the explicit instruction the first time instead
of trying yet another variant of "two-renderer hybrid".

**Lesson:** when the user explicitly authorises a major
refactor, take them at their word. Don't try to dodge it with
smaller iterations of an architecture they've already
rejected.

### 3. Didn't learn from existing open-source repos

The user said "study the good repos on GitHub" multiple times.
The canonical pattern (Squoosh — Google's own image
optimisation tool — uses Rust → WASM in the same browser tab)
was sitting there the whole time. Photopea, fabric.js, Konva,
Affinity Photo / Lightroom — every serious image tool either
runs natively (one engine for everything) or runs WASM/JS
(one engine in the webview). Tauri + two renderers is a
pattern none of the references use, for good reason.

**Lesson:** when the problem domain has well-known
open-source references, **read them before designing**, not
after the first three iterations have failed.

### 4. Shipped fixes without visual verification

The agent can't see the Tauri window. Multiple commits were
"this should fix it, please test" → user reports it doesn't →
another fix → repeat. Each round costs the user a manual
verification cycle.

**Lesson:** be explicit about the verification gap. When
shipping a UI fix that can't be programmatically verified, ask
the user to do one manual check before chaining the next
commit on top.

### 5. Tainted canvas in B.8

Forgot that `<img>` + `canvas.drawImage` + `getImageData`
produces a `SecurityError` for cross-origin images (Tauri's
`asset.localhost` vs the dev origin). This is a basic web API
gotcha that broke B.8 entirely until the next fix.
`fetch` + `createImageBitmap(blob)` is the right pattern (and
it's what Squoosh / Photopea use — see the "learn from repos"
lesson above).

**Lesson:** when integrating WASM with browser APIs around
images, route through `fetch` + `createImageBitmap` from the
start. Don't trust `<img>` + canvas for pixel access.

### 6. Misleadingly named test

`position_clamps_when_text_overflows` (pre-`2b5f76e`) used a
`TopLeft` position whose x = margin (always positive) — so the
`.max(0)` clamp it claimed to test was never exercised. The
test passed for the wrong reason. Discovered during the audit.

**Lesson:** test names are documentation. A test that doesn't
exercise what its name implies is worse than no test at all.

## What went well

### 1. B.8 architecture is genuinely sound

Once committed to WASM, the implementation was clean:
- Cargo workspace with `crates/engine` (pure compute, dual
  target) and `crates/engine-wasm` (thin wasm-bindgen wrapper)
- `wasm-pack build --target web` produces `src/wasm-engine/`
- `pnpm install` + `pnpm tauri dev` is all a contributor needs
  (artifacts committed to repo)
- Canvas2D + WASM render path is what Squoosh / Photopea use
- 15-40 ms per render, in-process, zero IPC, no debounce
  needed
- Pixel-for-pixel WYSIWYG by construction (same code on both
  sides)

### 2. Accepted B.7.x failure cleanly

When B.7.1 hybrid was rejected, the temptation was to try yet
another hybrid variant. Instead the response was to admit the
whole approach was wrong and execute the WASM refactor the
user had been asking for. Honest acknowledgement > defensive
iteration.

### 3. Documentation that survives

`docs/wysiwyg-contract.md` now documents the architecture
history (with the failed approaches and why each failed) so
future agents won't re-loop through them. `AGENTS.md` and the
freeze doc are kept current.

### 4. Bundled CJK font (B.6)

Removed an entire class of "missing font" UX papercuts. The
six built-in CJK presets now show real previews on first run,
no setup. The `bundle.resources` config also enforces the
font at compile time so packaged builds can't ship without it.

### 5. Polish bundle landed cleanly

Once the architecture was sound, the three polish items
(filename timestamps, export toast, loading skeleton) shipped
in a single focused commit with no architectural fights. The
toast system was new (about 100 lines) but stayed scoped:
calm-ink visual matching the rest of the app, four-locale
i18n, `prefers-reduced-motion` respected.

### 6. Saved memories with non-obvious context

`feedback_vite_port_workaround.md` captured the Windows port
issue with enough detail that future sessions can recognise
it and apply the fix without re-investigating. Memories
should be like this — non-obvious context, not
re-derivable-from-code facts.

## State at end of session

- Branch: `ui-v3-product-flow`
- HEAD: `aa7680f` (polish bundle)
- Working tree: clean, in sync with origin
- Tests: 74 / 74 (30 lumark + 44 lumark-engine)
- Master / Milestone C: untouched
- Architecture: B.8 (WASM in webview). Single renderer.
  Pixel-perfect WYSIWYG. Workspace-based.

## Roadmap items still open (next session prep)

From `docs/ux-review-and-roadmap.md`, in rough priority:

1. **B1: drag-to-position in the canvas.** The 9-grid is good
   but indirect. Canvas hit-test on the rendered watermark,
   pointer events to update `offsetX/Y` on `VisibleConfig`,
   snap-to-grid on release. Plan exists from earlier in this
   session — see message history for the sketch.

2. **B2: recent files thumbnails on empty workbench.** Data
   already in store (`recentImagePaths`). Need to also
   persist last-loaded `previewPath` per source so the empty
   workbench can show thumbnails instead of just filenames.

3. **B3: save/load watermark profiles as JSON.** Existing
   `savePreset` / `loadPresets` are localStorage-based. A
   proper "Save as preset" button + a file-based export/
   import path so users can share presets.

4. **B5: live thumbnail re-render on watermark change.** The
   strip thumbnails could re-render with the current
   watermark so the user spot-checks across the batch. WASM
   makes this cheap; previously this was a hard ask because
   of Rust IPC cost. Worth revisiting now.

5. **Release / build hardening.** Tauri packaging on Windows
   and macOS, code signing, CI for the validation suite,
   release notes template. Boring but unblocks shipping.

6. **Milestone C** (invisible watermark LSB embed/extract).
   Untouched, untouched, untouched. Design first; do NOT
   start implementation without explicit approval.

## Lessons for the next agent

If a future session reads this:

1. **The WYSIWYG architecture is settled.** Don't try to
   "improve" it by going back to a CSS overlay. The history
   table in `docs/wysiwyg-contract.md` documents every
   approach that was tried and why each failed. Stay in B.8.

2. **Engine changes need `pnpm wasm:build` after.** Native
   tests can pass while the webview still shows old engine
   behaviour because the WASM bundle is stale. Make rebuilding
   the WASM part of any engine-edit workflow.

3. **The user's three implicit requirements never change:**
   visible-during-drag, WYSIWYG, smoothness. Don't trade any
   of them for the others. Architecturally B.8 satisfies all
   three; any architectural change has to clear the same bar.

4. **Use the toast for global status, the Output page for
   detail.** Don't add modal dialogs to confirm exports or
   anything else — that's the path Lumark explicitly avoids.

5. **Read `docs/wysiwyg-contract.md` before touching
   `PreviewCanvas.tsx` or `crates/engine/`.** It will save
   the next round of "let me try a CSS overlay just for the
   live preview…" loops.
