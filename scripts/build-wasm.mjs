// Builds the preview engine into src/wasm-engine.
//
// The compiled file is committed, and Rust writes source paths into panic
// messages. Mapping the local folders to neutral names keeps them out of
// the repository and lets two machines produce the same file.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const cargoHome = process.env.CARGO_HOME ?? join(homedir(), ".cargo");
const flags = [`--remap-path-prefix=${cargoHome}=cargo`, `--remap-path-prefix=${root}=lumark`];

const args = ["build", "crates/engine-wasm", "--target", "web"];
args.push("--out-dir", "../../src/wasm-engine", "--out-name", "lumark_engine");
if (process.argv.includes("--dev")) args.push("--dev");

const result = spawnSync("wasm-pack", args, {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: flags.join("\x1f") },
});
if (result.error) {
  console.error(`Could not run wasm-pack: ${result.error.message}`);
  process.exit(1);
}
rmSync(join(root, "src/wasm-engine/.gitignore"), { force: true });
process.exit(result.status ?? 1);
