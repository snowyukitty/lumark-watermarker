# Batch Confidence implementation checkpoint — 2026-09-08

## Outcome and scope

Implemented on `review/batch-confidence`, following the review of `ba334bc`.
The accepted Studio layout, local processing, shared native/WASM renderer,
metadata stripping, and PNG-only hidden messages are preserved. This is a
preview-alpha engineering checkpoint, not a release or a version bump.

- Output encoding now writes a same-directory temporary file, explicitly
  flushes and syncs it, and finalizes without replacing an existing path.
  Collisions get numbered names, including concurrent exports and source
  aliases. Results report the actual finalized path. Invalid Windows
  filename components and path separators are rejected.
- Each UI run captures its images and configurations before starting.
  Completed results survive later failures. Cancel finishes the current
  image; Retry unfinished processes only failed/cancelled items using the
  original settings. Editing controls affects the next new run. The saved
  snapshot is in memory only; quitting does not resume an export.
- Output shows proposed source-to-destination names and the effective format
  (PNG when embedding a nonempty hidden message). The estimate renders the
  first selected image through the same native composition and encoder as
  export. Proposed names are advisory: another writer or timestamp change
  can change the final name, which is shown in results.
- Logo loading belongs to the app lifecycle, above page routing. Asset
  revisions invalidate previews; cancelled loads cannot replace a newer
  logo. Missing assets show relink guidance and can be selected again.
  Downsampled logo pixels carry original dimensions, keeping the same
  proportional footprint as native export. Preview errors can recover
  without remounting the editor.
- Profiles are versioned, validated before use, and applied in one store
  update. Legacy profiles migrate to version 1 with no inherited logo.
  Saves use a flushed/synced temporary file. The 1 MiB limit applies to both
  import and save. Profiles store a local logo path, not embedded logo
  bytes; relink when moving between machines. Per-image overrides are
  cleared when applying a global profile.
- Folder imports deduplicate canonical paths and terminate on directory
  cycles. Bounds: 10,000 images, 20,000 directories, 50,000 queued/current
  folder entries. Read errors and limits are reported. Decoded thumbnail
  buffers use an 8 MiB LRU; offscreen rows unmount in either rail mode.
- Numeric ranges, colors and custom anchors are checked at profile/native
  boundaries, and malformed persisted values fall back to defaults.
  Auxiliary text/logo render buffers have a 64-megapixel limit.
- New controls and guidance cover English, Japanese, Traditional Chinese,
  and Simplified Chinese. Native color controls now fit their swatches.

## Verification evidence

- `pnpm check:state`: **22 passed**, including atomic profile application,
  invalid-profile rollback, cancellation, partial failures, malformed IPC
  results, effective format, bounded cache, persistence and locale coverage.
- `cargo test --workspace`: **104 passed** (28 Tauri + 76 engine). New tests
  include concurrent collisions, hard-link/source aliases, Windows path
  casing, partial/flush/finalization failures, profile integrity, logo
  dimensions, and an actual Windows junction-cycle fixture.
- `pnpm wasm:build`: generated bindings and WASM refreshed from source.
- `pnpm check:parity`: **12 frames, zero differing RGBA channels** across
  native and the generated WASM module, using identical source/font/logo
  inputs. Covers Latin/CJK, multiline, rotation, stroke, tile, transparency,
  custom placement and downsampled-logo logical dimensions.
- `pnpm qa:image`: generated/reopened PNG, JPG and WebP samples successfully;
  repeat runs preserve previous generated outputs.
- Final build, layout, installer and hosted CI results are recorded in the
  [current snapshot](v0.1-preview-alpha-freeze.md).

The browser suite uses a synthetic Tauri IPC boundary and generated images,
while executing the real React state/effects and real WASM renderer. It
asserts navigation instead of optional clicks, renders a 100-image set,
checks mounted canvas bounds, exercises logo races/error recovery and the
queue controls, and measures overflow at 960×600, 1280×800 and 1440×900.
It does not establish native-dialog, filesystem or asset-protocol behavior.

The full-repository formatting check initially reported both existing and
new formatting differences. Changed Rust files were formatted with
`rustfmt`; unrelated files were not reformatted.

Local installer: `target/release/bundle/nsis/Lumark_0.1.0_x64-setup.exe`
(15.4 MiB, unsigned). Built via `pnpm build:exe` after the final application
changes; SHA-256:
`9053bc55715dbe700c46f3adefb19601062d61c990dfc5554ee2c7b10c7a636f`.

## Remaining acceptance boundary

Real Tauri manual QA was **not run**: the computer-use tool reported
`Computer Use native pipe is unavailable` / Windows error 2. The required
[manual checklist](manual-qa-image-preview.md) remains the release gate,
especially packaged asset loading, large/transparent logos, reopen/relink,
dragging, dialog cancellation and export comparison. An installer build
alone does not satisfy it.

Identical-input parity does not imply identical exported/preview pixels:
source previews remain downscaled, white-flattened JPEGs, native export
uses the original source, and larger logos retain extra detail natively.
EXIF orientation normalization and color-management changes were not added.
Optional runtime bold-font bytes were not separately exercised in the new
parity fixtures. No performance latency target or whole-process memory
ceiling is claimed; the cache test establishes the decoded-buffer budget.

A run freezes configurations and path references, not the bytes of files
that another program can modify. A crash can leave temporary files; ordinary
encoding/finalization errors clean them up. No whole-batch rollback or
power-loss durability guarantee is made.

## Handoff

Path scope: this repository only. Source changes span export/overlay
engine code, WASM bindings, native batch/estimate/plan/profile/image commands,
frontend queue/store/assets/editor/output controls, fixtures, workflows and
documentation. Generated WASM is committed; QA files and the unsigned
installer stay under ignored `target/`.

The user-authorized checkpoint is pushed to
[`review/batch-confidence`](https://github.com/snowyukitty/lumark-watermarker/tree/review/batch-confidence).
Implementation: `ee8d5ab`; browser-harness follow-up: `bc0ca62`. No release,
tag, visibility change or merge to master was made. The project lease was
held through the final documentation push and is released at session close.
Verify current lease/Git state before resuming. Next acceptance task is the
real Tauri checklist before considering this checkpoint for release.


## Hosted validation follow-up

The first [Windows validation run](https://github.com/snowyukitty/lumark-watermarker/actions/runs/34179011689)
passed WASM/frontend builds, frontend/Rust tests, parity and image QA, then
failed in browser automation with CDP `Promise was collected`.

Navigation/reload invalidating a pending evaluation is a documented cause
of this error ([chrome-remote-interface troubleshooting](https://github.com/cyrus-and/chrome-remote-interface)).
A cold Vite reload is a plausible cause here, not proven by the CI stack
alone. The harness now subscribes to page load before navigating, retains
pending evaluation promises, and restarts a whole case up to twice only
for explicit execution-context resets. Product assertions still fail
immediately; no case or verification gate is skipped. Per-case logging
identifies any future failure.

Cold-cache and forced-navigation checks are available locally:

```powershell
$env:LUMARK_COLD_START = '1'
$env:LUMARK_TEST_CONTEXT_RESET = '1'
pnpm check:ui-overflow
```

These options affect only the test harness. The installer and application
code are unchanged by this follow-up. See the snapshot for the final hosted
result and tested commit.

Final [Windows validation](https://github.com/snowyukitty/lumark-watermarker/actions/runs/34180016894) **passed** on `bc0ca62`.
The forced-cold-start plus injected-navigation test also passed locally,
including a logged complete-case restart. The final follow-up commit only
records documentation; application and test sources match the validated
revision. Local temporary browser/Vite processes have been stopped.
