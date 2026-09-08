import { build } from "vite";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const outDir = join(root, "target", "frontend-tests");

// Reuse the project's TypeScript build tool and Node's test runner.
// Test output stays under the ignored build directory.
await build({
  root,
  configFile: false,
  logLevel: "warn",
  build: {
    ssr: join(root, "tests", "state.test.ts"),
    outDir,
    emptyOutDir: false,
    rollupOptions: { output: { entryFileNames: "state.test.mjs" } },
  },
});
const result = spawnSync(process.execPath, ["--test", join(outDir, "state.test.mjs")], {
  cwd: root,
  stdio: "inherit",
  windowsHide: true,
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
