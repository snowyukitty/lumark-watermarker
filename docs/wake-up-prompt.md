# Lumark — wake-up prompt

Updated: 2026-09-08. Paste the block below into a new project session.

```text
Continue Lumark, a local-first desktop watermark studio.
Read the AI_Projects workspace AGENTS.md explicitly, then repo AGENTS.md.
Inspect Git status/history and coordination leases before writing.

Read docs/v0.1-preview-alpha-freeze.md, then
 docs/session-2026-09-08-batch-confidence.md for implementation and evidence;
 docs/usage-guide.md for current operations;
 docs/wysiwyg-contract.md before renderer or asset edits;
 docs/manual-qa-image-preview.md for the required desktop acceptance gate.
The September next-milestone review and older engineering logs preserve
historical findings. Their pre-implementation open statuses are superseded
by the current session checkpoint.

Work is on review/batch-confidence, based on master at ba334bc. Inspect
actual branch/remotes; do not switch blindly. The user requested a GitHub
checkpoint push. This is preview-alpha, not a version bump or release.

Implemented: safe keep-both output finalization, immutable run settings,
cancel/retry and retained results, planned names/effective PNG summaries,
rendered selected-image size estimates, validated versioned profiles,
logo lifecycle/logical-size parity, bounded thumbnail cache/virtual rows,
and cycle-safe directory traversal. LSB, PDF, logos, profiles, tiling and
CLI already existed before this checkpoint; do not rebuild them as new work.

Native and WASM still share the Rust renderer; never add a CSS watermark
overlay or hybrid path. Rebuild WASM after engine edits. Identical-input
parity passes 12 frames; resized/white-flattened JPEG preview sources are
not pixel-identical to full source export. Preserve scoped cached assets,
no cloud/login/telemetry, metadata stripping, separate visible/hidden text,
lossless WebP, PNG-only LSB and all four UI languages.

Verification commands: pnpm check:state; cargo test --workspace;
pnpm wasm:build; pnpm check:parity; pnpm build; pnpm qa:image;
pnpm check:ui-overflow; pnpm tauri build --bundles nsis.
Baseline: 22 frontend tests, 104 Rust tests, 12 parity frames and loaded
browser fixtures at 960x600, 1280x800, 1440x900. Browser IPC is synthetic.
Real Tauri manual QA was unavailable because the computer-use native pipe
was missing. Run that checklist before treating this as release-ready.

Follow current owner/workspace publication authority. No release/tag,
visibility change or broad UI redesign is authorized by historical logs.
Report actual checks, outstanding acceptance, installer/WASM status and
lease state. Keep the checkpoint resumable and avoid unrelated work.
```
