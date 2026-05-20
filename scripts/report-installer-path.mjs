/* eslint-disable no-console */
// After `pnpm build:exe` finishes, print the absolute path of the
// NSIS installer (and its sha256) so the user doesn't have to hunt
// through target/release/bundle/nsis/. The name floats with the
// version in tauri.conf.json, so we resolve by glob.

import { readdirSync, statSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

// Since the move to a Cargo workspace (B.8), Tauri's `target/`
// lives at the workspace root, not under src-tauri/. The NSIS
// bundle ends up at <repo-root>/target/release/bundle/nsis/.
const bundleDir = resolve(
  process.cwd(),
  "target",
  "release",
  "bundle",
  "nsis"
);

let entries;
try {
  entries = readdirSync(bundleDir);
} catch (err) {
  console.error(`[lumark] could not read ${bundleDir}: ${err.message}`);
  process.exit(1);
}

const installers = entries
  .filter((n) => /^Lumark_.*_x64-setup\.exe$/.test(n))
  .map((n) => {
    const p = join(bundleDir, n);
    return { path: p, mtimeMs: statSync(p).mtimeMs };
  })
  .sort((a, b) => b.mtimeMs - a.mtimeMs);

if (installers.length === 0) {
  console.error(
    `[lumark] no NSIS installer found in ${bundleDir} after build.`
  );
  process.exit(1);
}

const newest = installers[0];
const hash = createHash("sha256").update(readFileSync(newest.path)).digest("hex");
const bytes = statSync(newest.path).size;
const mb = (bytes / (1024 * 1024)).toFixed(1);

console.log("");
console.log("[lumark] installer ready:");
console.log(`         ${newest.path}`);
console.log(`         ${mb} MiB · sha256 ${hash}`);
console.log("");
