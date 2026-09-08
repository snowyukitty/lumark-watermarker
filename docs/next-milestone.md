# Next milestone: Batch Confidence

Reviewed: 2026-09-08. Baseline: `ba334bc` on `master`.
Status: the implementation is checkpointed on `review/batch-confidence`.
See [implementation and evidence](session-2026-09-08-batch-confidence.md)
for current behavior. The findings and initial-pass log below preserve the
pre-implementation review; their original open statuses are historical.
Real Tauri manual acceptance remains required. This is not a v0.2 release.

## Product assessment

Lumark already has a useful feature set: text, logos, tiling, per-image
edits, hidden messages, presets, profiles, PDF output, and a CLI. The
shared Rust engine, local processing, bundled CJK font, and restrained
desktop layout are foundations worth preserving.

The next valuable milestone is making a whole batch predictable. A user
should be able to prepare a client watermark, review varied images,
export them without losing files, and recover individual failures without
repeating successful work. This advances the existing product direction.

Adding more watermark types before closing these workflow gaps would
increase the number of combinations whose correctness is uncertain.

## Findings and evidence

P0 means potential file loss; P1 means incorrect output, blocked work,
or untrustworthy feedback; P2 means resilience or verification debt.
"Code-confirmed" means the control/data path was inspected; it does not
claim a desktop reproduction. Tests added in this pass run the actual
store and the production eligibility helper.

| Priority | Finding | Evidence and consequence | State |
|---|---|---|---|
| P0 | Output collisions overwrite files | `crates/engine/src/export.rs::build_output_path` returns a deterministic path; `encode_to_path` uses `File::create`. Same basenames from different folders and repeated exports target the same file. Source protection compares lexical paths only, not file identity. | Repeated-export overwrite reproduced via CLI; alias cases code-reviewed only; open |
| P1 | Success can precede a failed buffered write | `encode_to_path` returns without explicitly flushing its `BufWriter`. Final buffered-write errors cannot be reported by its destructor. Encoding also writes directly to the final path, leaving partial files on failure. | Code-confirmed; open |
| P1 | Large logo preview and export disagree | `commands/watermark_image.rs` limits logo dimensions to 2000; `commands/batch.rs` opens the original logo. `image_overlay.rs` scales using the supplied logo's natural dimensions. A 4000-wide logo becomes half as wide proportionally in preview. | Code-confirmed; open |
| P1 | Replacing a logo does not invalidate rendered previews | `ImageWatermarkPanel` updates the mutable WASM logo cache, while `PreviewCanvas` and `WatermarkedThumb` depend on config, not a logo asset revision. An asynchronous replacement can remain invisible until another edit. | Code-confirmed; desktop timing not exercised |
| P1 | Removing selected images leaves stale selection/overrides | `store.ts::removeImage` previously removed only the image; the remaining selection could filter export down to zero images. Clearing/reopening could resurrect old per-image text. | Reproduced and fixed |
| P1 | Logo placement is lost on restart | `sanitizeImageWatermarkConfig` ignored persisted `position`; malformed visible positions also reached the canvas unchecked. | Reproduced and fixed |
| P1 | Per-image-only text cannot enable export | `useExport` previously checked only global text. It also counted an enabled logo switch with no logo path as an active watermark. | Fixed; eligibility regressions added |
| P1 | Profile contents bypass configuration validation | `commands/profiles.rs` uses `serde_json::Value`; `Inspector.tsx` merges loaded objects directly. Profiles omit logo assets/path, so a saved logo setup is not self-contained and can reuse a previously loaded logo. | Code-confirmed; open |
| P1 | UI output summary can describe a different format | `TaskBar` and `OutputPage` use the requested format/name; native hidden-mark embedding forces PNG. The size estimator encodes the first original image without the watermark or selected-subset semantics. | Code-confirmed; open |
| P2 | A later override export failure discards earlier results | `useExport` invokes one batch per overridden image; outer `catch` calls `finishExportRun([], msg)`, losing already collected successes. | Code-confirmed; open |
| P2 | Directory traversal is unbounded | `images.rs::walk_directory` follows `path.is_dir()` recursively, with no visited-directory set and silent `read_dir` failures. Junction/symlink cycles need platform fixtures. | Code-confirmed; cycle fixture not run |
| P2 | Thumbnail resources are not bounded over a long session | `WatermarkedThumb` has a module-level buffer map without eviction; `Workspace::VirtualRow` keeps rows mounted after first visibility. | Code-confirmed; memory not profiled |
| P2 | Reset leaves newer preferences behind | Recent colors and strip-collapse preference were omitted from reset. | Reproduced and fixed |
| P2 | Documentation and test coverage overstate readiness | Old wake-up/freeze documents still describe superseded branches and unimplemented LSB. Overflow checks use optional DOM clicks and no loaded-image fixtures, so their green result cannot establish editor interaction coverage. | Entry documents corrected; broader QA open |

## Research applied to the design

Collision reproduction used only the generated QA sample and a new directory
under ignored `target/`. Two CLI runs with `--text FIRST` then `--text SECOND`
both reported `1/1 succeeded`. There was only one output afterward; its
SHA-256 changed on the second run while the source SHA-256 remained unchanged.
This establishes repeated-output overwrite, not source-alias safety.

1. **Define collision policy before a batch starts.** digiKam exposes
   destination, source/target filename examples, and explicit existing-file
   behavior. Lumark can adopt the predictable workflow with a smaller UI:
   default to keeping both files and show the resulting names.
   [digiKam queue settings](https://docs.digikam.org/en/batch_queue/queue_settings.html).
2. **Make non-overwrite enforcement atomic.** Rust documents
   `OpenOptions::create_new(true)` as atomic and failing when a file or
   dangling symlink already exists. An `exists()` check followed by
   `File::create` cannot provide that guarantee. Atomic reservation alone
   does not make the entire encoding transaction atomic; finalization and
   failure cleanup require their own design.
   [Rust OpenOptions](https://doc.rust-lang.org/std/fs/struct.OpenOptions.html#method.create_new).
3. **Separate orientation from metadata preservation.** `image` exposes
   decoder orientation and an operation to apply it. Normalizing pixels
   can be designed while continuing to strip exported EXIF. This is a
   follow-up investigation, not an implemented behavior in this pass.
   [ImageDecoder](https://docs.rs/image/latest/image/trait.ImageDecoder.html#method.orientation),
   [Orientation](https://docs.rs/image/latest/image/metadata/enum.Orientation.html).

These references support specific mechanisms. They do not establish
Lumark's performance, visual quality, or feature parity with other tools.

## Proposed delivery sequence

### 1. Protect outputs and retain results

Introduce a native export plan containing each source, effective config,
effective format, destination candidate, and preflight status. Both GUI
and CLI should use the same output-policy implementation. Treat custom
filename text as a filename component: reject separators, absolute paths,
traversal, and Windows-invalid/reserved names.

Default collision policy: keep both, with deterministic numbered suffixes.
Never truncate an existing destination. Protect every source in the batch,
not just the image currently being processed. Use atomic no-clobber
operations to enforce the policy even if another process creates a file
after planning. Encode into a same-directory temporary file, explicitly
flush/close successfully, then finalize using a tested non-replacing
operation. Do not assume ordinary `rename` has no-clobber semantics.
If finalization encounters a collision, allocate the next candidate.

Keep a per-item result ledger as work completes. A later exception must
preserve earlier successes. Add cancellation between images and retry
only failed items from the same configuration snapshot. Start with one
worker; concurrency comes after collision and resource guarantees.

Acceptance:

- Export two different `photo.jpg` files into one folder: both survive.
- Repeat the export: earlier outputs and every source remain byte-identical.
- Test case aliases, links/junctions, destination aliases, and a concurrent
  creator on Windows; unsupported filesystem behavior fails explicitly.
- Simulate encoding, flush, and finalization failures: no false success,
  no valid-looking partial final file, cleanup confined to owned temp files.
- Inject an error after item 2: completed results remain visible; retry
  processes only failed/unprocessed items as explicitly selected.

### 2. Make preview inputs agree with export

Create a shared logo preparation contract. Preserve logical original
dimensions independently of downscaled pixel buffers, or normalize the
asset identically for preview and export. Decide explicitly whether
normalization may reduce export detail before implementing that option.

Model asset lifecycle as loading/ready/error plus a revision. A successful
logo replacement increments the revision and schedules all dependent
previews. Old async work must not paint over newer work. Keep bounded
decoded-image caches; use measurement to choose limits.

Keep the existing WASM renderer. Exact pixel equality is meaningful for
identical RGBA input, fonts, assets, and config at the same dimensions.
Across preview/export resolutions, verify proportional placement with
tolerances for rounding and resampling. Include alpha and color-pipeline
differences explicitly; a white-flattened JPEG is not an RGBA original.

Acceptance:

- Compare committed WASM output and native output on identical fixtures.
- Cover logos below/above 2000 px, CJK/Latin, rotation, stroke, tile,
  custom anchors, portrait/landscape, and transparent source images.
- Change logos without touching sliders: canvas and thumbnails update.
- Rapidly switch A → B → C while decode is delayed: only C can become ready.
- Record input-to-painted-frame latency and memory on a named machine with
  1/20/100-image batches before choosing performance targets.
- Run the real Tauri asset-protocol manual checklist after implementation.

### 3. Make setup reusable and export status truthful

Version `.lumark` profiles and validate every field before applying any
change. A failed import leaves the previous setup intact. Use shared
validation rules for persistence, profile import, and native commands.
Define logo references explicitly, with a relink action for missing local
assets; portable bundles must be opt-in because profiles may contain
private watermark text and paths.

Use the same effective-format calculation in the action bar, output page,
filename preview, estimate, and native plan. Estimate the selected rendered
image, label scope clearly, and discard stale asynchronous results.

Acceptance:

- Old valid profiles migrate; malformed numbers, anchors, and tile values
  fail clearly without partially mutating state.
- A saved logo profile restores the intended logo or asks to relink it.
- Hidden embed with JPG selected consistently displays PNG and a `.png`
  destination before export.
- Selection changes update count, filename examples, and estimate scope.
- Save/reopen/reset/import flows have automated state coverage.

## UX refinement within the accepted layout

Keep Workspace, Presets, Output, and Settings. Concentrate new information
on existing surfaces:

- Action bar: actual selected count, effective format, destination, and
  a single clear export action. While running, show progress and Cancel.
- Output page: planned source → output names and per-item status. After
  completion, retain success rows and offer Retry failed / Show in folder.
- Inspector: make Global / This image scope explicit. Profile load errors
  and missing-logo relinking appear near the profile controls.
- Preview: keep the last valid frame while an asset loads, with a truthful
  pending/error indication. Do not silently represent stale pixels as ready.

No broad visual redesign is proposed. User-facing additions must cover
all four locales and keyboard operation. Verify the actual 960×600 minimum
window as well as 1280×800 and 1440×900, with images loaded.

## Beyond this milestone

After these acceptance gates pass, the next creative extension worth
prototyping is reusable brand profiles with a reliable per-image review
flow. Multi-text layers and a richer font system remain later product
choices. Font shaping, variation-axis selection, rasterization, and font
licensing are distinct concerns and need a dedicated technical spike.

Preserve local-first processing, metadata stripping, separate visible and
hidden text, PNG-only LSB, lossless WebP, and the single renderer. Signing,
new platform support, robust invisible-watermark research, and any new
product direction require their own scope decisions.

## Initial review pass: implementation and handoff (historical)

Objective: review current code, establish a prioritized milestone, and
repair a bounded set of frontend state defects.

Changed areas: `src/lib/store.ts`, `src/lib/useExport.ts`, new pure
`src/lib/exportEligibility.ts`, `tests/state.test.ts`, the state-check
runner/package script, workflow validation steps, and entry/review docs.
Selection cleanup deliberately discards per-image overrides when their
image leaves the workspace. Existing finite custom positions, including
off-canvas positions, remain valid; no persisted schema version bump.

Verification:

- Original code: all 7 initial state regression cases failed, reproducing
  selection cleanup, stale overrides, position restoration/validation,
  and incomplete preference reset.
- Fixed code: `pnpm check:state` passes 12 tests.
- `pnpm build` passes TypeScript and production bundling.
- `cargo test --workspace` passes 90 tests (23 Tauri + 67 engine).
- `pnpm qa:image` generated three outputs successfully; it is not a visual
  parity assertion. `pnpm check:ui-overflow` passed the existing 1280×800
  and 1440×900 checks; real loaded-editor behavior was not covered.
- The new check is wired into CI, snapshot, and release workflows. Hosted
  workflows were not run in this pass.
- No renderer, native command, WASM artifact, or LSB implementation changed.
  WASM rebuild, installer build, and real Tauri manual QA were not run.

The open findings above are not fixed by this state-integrity patch. Start
the next implementation with output collision/finalization tests, then
logo asset parity. No release, tag, push, or broad UI redesign is included.
