// Proves the promise in docs/wysiwyg-contract.md: the committed WASM engine
// (the live preview) and the native engine (export) draw the same pixels.
//
// It also fails when somebody changes the engine and forgets to run
// `pnpm wasm:build`. Inter Bold is optional and only native code finds it
// on disk, so remove a local copy before running this check.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  clear_watermark_image,
  initSync,
  render_marks,
  set_watermark_image,
} from "../src/wasm-engine/lumark_engine.js";

const root = resolve(import.meta.dirname, "..");
const folder = mkdtempSync(join(tmpdir(), "lumark-parity-"));
const read = (name) => new Uint8Array(readFileSync(join(folder, name)));

try {
  const native = spawnSync(
    "cargo",
    ["run", "--quiet", "-p", "lumark-engine", "--example", "parity_cases", "--", folder],
    { cwd: root, stdio: "inherit" }
  );
  if (native.status !== 0) throw new Error("The native renderer did not run.");

  initSync({ module: readFileSync(join(root, "src/wasm-engine/lumark_engine_bg.wasm")) });
  const { cases, logo } = JSON.parse(readFileSync(join(folder, "cases.json"), "utf8"));

  let failures = 0;
  for (const item of cases) {
    if (item.logo) set_watermark_image(read(logo.file), logo.width, logo.height);
    else clear_watermark_image();

    const source = read(item.source);
    const expected = read(item.expected);
    const actual = render_marks(
      source,
      item.width,
      item.height,
      JSON.stringify(item.visible),
      item.logo ? JSON.stringify(item.logo) : "",
      read(item.tone)
    );

    let different = 0;
    let largest = 0;
    let drawn = 0;
    for (let i = 0; i < expected.length; i++) {
      const gap = Math.abs(expected[i] - actual[i]);
      if (gap > 0) different++;
      if (gap > largest) largest = gap;
      if (expected[i] !== source[i]) drawn++;
    }
    // A case that draws nothing would compare equal and prove nothing.
    const ok = expected.length === actual.length && different === 0 && drawn > 1000;
    if (!ok) failures++;
    const detail = ok ? "" : `  ${different} bytes differ, by up to ${largest}; ${drawn} drawn`;
    console.log(`${ok ? "same" : "DIFFERENT"}  ${item.name}${detail}`);
  }

  if (failures > 0) {
    console.error(
      `\n${failures} of ${cases.length} cases differ. If the engine changed, run \`pnpm wasm:build\`.`
    );
    process.exitCode = 1;
  } else {
    console.log(`\nPreview and export are identical in all ${cases.length} cases.`);
  }
} finally {
  rmSync(folder, { recursive: true, force: true });
}
