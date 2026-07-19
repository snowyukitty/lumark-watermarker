# Third-Party Notices

Lumark's own source code is licensed under the MIT License (see
`LICENSE`). This file inventories third-party material redistributed
with the Lumark repository and its packaged builds, which is licensed
separately. Library dependencies pulled at build time are listed in
`pnpm-lock.yaml` (npm) and `Cargo.lock` (Rust) and remain under their
respective upstream licenses.

## Fonts (vendored in this repository)

| Font | Files | License | Source |
|---|---|---|---|
| **Inter Variable** | `public/fonts/Inter-VariableFont_opsz,wght.ttf` | SIL Open Font License 1.1 — `public/fonts/OFL.txt` | © The Inter Project Authors, <https://github.com/rsms/inter> |
| **Noto Sans TC** (Traditional-Chinese subset) | `src-tauri/resources/fonts/NotoSansTC-Regular.otf` | SIL Open Font License 1.1 — `src-tauri/resources/fonts/OFL.txt` | © Adobe, Reserved Font Name "Noto Sans"; distributed by Google, <https://github.com/notofonts/noto-cjk> (`Sans/SubsetOTF/TC/`) |

Packaged builds bundle `NotoSansTC-Regular.otf` together with its
`OFL.txt` (see `bundle.resources` in `src-tauri/tauri.conf.json`),
and embed Inter Variable in the binary at compile time. The OFL
permits both forms of redistribution provided the license text
accompanies the font; keep both `OFL.txt` files when forking.

The optional `Inter-Bold.ttf` drop-in is **not** shipped in this
repository; users who add it are covered by the same Inter OFL
license.

## Notable runtime libraries

Compiled into the shipped application (not vendored as source):

- **Tauri** and its plugins — MIT OR Apache-2.0
- **image**, **imageproc**, **ab_glyph**, **serde**, **chrono**
  (Rust) — MIT and/or Apache-2.0
- **React**, **Zustand**, **Tailwind CSS**, **clsx**,
  **tailwind-merge** — MIT
- **lucide-react** (UI icons) — ISC

This list highlights the major direct dependencies; the lockfiles are
authoritative for the complete dependency tree and exact versions.

## Sample / test assets

All images used by tests, the repeatable QA example
(`crates/engine/examples/release_image_qa.rs`), and preset preview
chips are **generated synthetically at runtime** (gradient fills) —
no photographs or third-party images are stored in this repository.
Screenshots under `docs/screenshots/` show only the app's own UI
with placeholder data.
