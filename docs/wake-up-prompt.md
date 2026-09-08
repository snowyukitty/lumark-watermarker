# Lumark — wake-up prompt

Updated: 2026-09-08. Paste the block below into a new project session.

```text
Continue Lumark, a local-first desktop watermark studio.
Read the AI_Projects workspace AGENTS.md explicitly, then repo AGENTS.md.
Inspect git status/history and coordination leases before writing.

Read in order:
1. docs/v0.1-preview-alpha-freeze.md — current state and verification.
2. docs/next-milestone.md — Batch Confidence review/design.
3. docs/usage-guide.md — workflow; some historical copy remains stale.
4. docs/wysiwyg-contract.md — required before PreviewCanvas/engine edits.
5. docs/session-2026-05-19-retrospective.md — rejected renderer approaches.
6. docs/manual-qa-image-preview.md — required for renderer/asset changes.
The handoff, old roadmap, and UI redesign history are historical references.

Baseline is v0.1 preview-alpha on master. The September review patch uses
review/batch-confidence. Inspect actual Git state; do not switch blindly.
Text, logo overlay, tile, per-image overrides, profiles, PNG/JPG/WebP/PDF,
CLI, and Milestone C PNG-only LSB embed/extract are already implemented.

Preserve the shared native/WASM engine and in-webview Canvas2D rendering.
No CSS watermark overlay or hybrid renderer. Shared code does not fix
mismatched assets: oversized-logo and cache-invalidation defects remain.
Rebuild WASM after engine edits and perform required real Tauri QA.

Recommended next implementation: output collision/finalization safety,
then logo asset parity. Batch Confidence is a proposal, not a completed
release. The review patch repairs selection cleanup, persisted positions,
reset completeness, and per-image export eligibility.

Keep local-first, no cloud/login/telemetry, scoped assets, separate visible
and hidden text, disabled EXIF preservation, lossless WebP, and PNG-only LSB.
LSB is not robust ownership proof. Keep the accepted Studio UI and 4 locales.

Checks: pnpm check:state; pnpm build; cargo test --workspace;
pnpm qa:image; pnpm check:ui-overflow.
September review: 12 frontend tests and 90 Rust tests passed. Overflow
checks do not cover loaded-editor behavior. No WASM rebuild, installer,
or real Tauri manual QA was run in the review.

Work on a task branch. Follow current owner/workspace publication authority;
old logs do not grant automatic push/merge/release permission. Report files,
actual verification, remaining findings, WASM status, and lease state.
```
