import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import init, { init_fonts, set_watermark_image_with_dimensions, render_watermark_v2 } from "../src/wasm-engine/lumark_engine.js";
await init({ module_or_path: await readFile(new URL("../src/wasm-engine/lumark_engine_bg.wasm", import.meta.url)) });
init_fonts();
const directory = new URL("../target/wasm-parity/", import.meta.url);
const source = await readFile(new URL("source.rgba", directory));
const logo = await readFile(new URL("logo.rgba", directory));
const cases = JSON.parse(await readFile(new URL("manifest.json", directory), "utf8"));
for (const [index, item] of cases.entries()) {
  set_watermark_image_with_dimensions(logo, 40, 20, ...item.logical);
  const actual = render_watermark_v2(source, 320, 220, JSON.stringify(item.config), JSON.stringify(item.imageConfig));
  const expected = await readFile(new URL(item.expected, directory));
  assert.equal(actual.length, expected.length);
  let differences = 0, maximum = 0;
  for (let i = 0; i < actual.length; i++) {
    const difference = Math.abs(actual[i] - expected[i]);
    if (difference) differences++;
    maximum = Math.max(maximum, difference);
  }
  console.log(`Frame ${index}: ${differences} differing channels; maximum delta ${maximum}`);
  assert.equal(differences, 0, `Native/WASM mismatch in frame ${index}`);
}
console.log(`Native/WASM parity: ${cases.length} identical RGBA frames passed.`);
