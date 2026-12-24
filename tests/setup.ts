import { readFileSync } from "node:fs";
import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

// The real engine, read from disk because there is no server to fetch it
// from. Tests therefore see the same glyph coverage as the app.
vi.mock("../src/wasm-engine/lumark_engine.js", async (importOriginal) => {
  const engine = await importOriginal<typeof import("../src/wasm-engine/lumark_engine.js")>();
  const module = readFileSync("src/wasm-engine/lumark_engine_bg.wasm");
  return { ...engine, default: async () => engine.initSync({ module }) };
});

// jsdom has neither observers nor layout.
vi.stubGlobal(
  "IntersectionObserver",
  class {
    constructor(private report: (entries: { isIntersecting: boolean }[]) => void) {}
    observe() {
      this.report([{ isIntersecting: true }]);
    }
    disconnect() {}
  }
);
Element.prototype.scrollIntoView = () => {};

afterEach(() => {
  cleanup();
  localStorage.clear();
});
