import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { ImageItem } from "../src/lib/types";
import { checkEligibility } from "../src/lib/exportEligibility";

const storage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
    removeItem: (key: string) => { storage.delete(key); },
  },
});
const { useLumarkStore: store, STORE_KEY } = await import("../src/lib/store");

const photo = (path: string): ImageItem => ({
  path, name: path, size: 100, width: 100, height: 100, status: "pending",
});

beforeEach(() => {
  storage.clear();
  store.setState(store.getInitialState(), true);
});

test("removing the last selected image leaves remaining images exportable", () => {
  store.getState().addImages([photo("a.png"), photo("b.png")]);
  store.getState().toggleMultiSelect("a.png");
  store.getState().removeImage("a.png");
  assert.equal(store.getState().selectedPaths.size, 0);
  assert.equal(store.getState().selectedImagePath, "b.png");
});

test("removing an image preserves other selections and discards only its override", () => {
  store.getState().addImages([photo("a.png"), photo("b.png")]);
  for (const path of ["a.png", "b.png"]) {
    store.getState().toggleMultiSelect(path);
    store.getState().setImageOverride(path, { visibleMarkText: path });
  }
  store.getState().removeImage("a.png");
  assert.deepEqual([...store.getState().selectedPaths], ["b.png"]);
  assert.deepEqual(store.getState().imageOverrides, { "b.png": { visibleMarkText: "b.png" } });
});

test("clearing and reopening images does not resurrect per-image edits", () => {
  store.getState().addImages([photo("a.png")]);
  store.getState().setImageOverride("a.png", { visibleMarkText: "Old client" });
  store.getState().clearImages();
  store.getState().addImages([photo("a.png")]);
  assert.deepEqual(store.getState().imageOverrides, {});
});

test("logo position survives a persistence roundtrip", async () => {
  store.getState().setImageWatermarkConfig({ position: "top-left", opacity: 65 });
  await store.persist.rehydrate();
  assert.equal(store.getState().imageWatermarkConfig.position, "top-left");
  assert.equal(store.getState().imageWatermarkConfig.opacity, 65);
});

test("valid custom anchors survive a persistence roundtrip", async () => {
  for (const custom of [{ x: 0.23, y: 0.81 }, { x: -0.2, y: 1.2 }]) {
    const position = { custom };
    store.getState().setVisibleConfig({ position });
    store.getState().setImageWatermarkConfig({ position });
    await store.persist.rehydrate();
    assert.deepEqual(store.getState().visibleConfig.position, position);
    assert.deepEqual(store.getState().imageWatermarkConfig.position, position);
  }
});

test("malformed persisted anchors fall back without exposing invalid shapes to the canvas", async () => {
  for (const position of [null, "invalid", { custom: null }, { custom: { x: "oops", y: 0.5 } }]) {
    storage.set(STORE_KEY, JSON.stringify({ version: 1, state: {
      visibleConfig: { position }, imageWatermarkConfig: { position },
    } }));
    await store.persist.rehydrate();
    assert.equal(store.getState().visibleConfig.position, "center");
    assert.equal(store.getState().imageWatermarkConfig.position, "bottom-right");
  }
});

test("reset preferences clears all persisted preference fields added after v1", () => {
  store.getState().pushRecentColor("#123456");
  store.getState().setStripCollapsed(true);
  store.getState().resetPreferences();
  const saved = JSON.parse(storage.get(STORE_KEY)!).state;
  assert.deepEqual(saved.recentColors, []);
  assert.equal(saved.stripCollapsed, false);
});

test("per-image-only text enables export for that image", () => {
  assert.deepEqual(checkEligibility([photo("a.png")], { visibleMarkText: "" },
    { "a.png": { visibleMarkText: "Client A" } }, false, false, "output"), { ok: true });
});

test("text on an unselected image cannot enable an empty selected export", () => {
  assert.deepEqual(checkEligibility([photo("b.png")], { visibleMarkText: "" },
    { "a.png": { visibleMarkText: "Client A" } }, false, false, "output"),
    { ok: false, reasonKey: "export.needWatermark" });
});

test("an explicit empty override replaces global text for eligibility", () => {
  assert.deepEqual(checkEligibility([photo("a.png")], { visibleMarkText: "Global" },
    { "a.png": { visibleMarkText: " " } }, false, false, "output"),
    { ok: false, reasonKey: "export.needWatermark" });
});

test("image and hidden marks remain independently exportable", () => {
  for (const [imageActive, hiddenActive] of [[true, false], [false, true]]) {
    assert.deepEqual(checkEligibility([photo("a.png")], { visibleMarkText: "" },
      {}, imageActive, hiddenActive, "output"), { ok: true });
  }
});

test("eligibility preserves missing-image, missing-watermark, and missing-folder guidance", () => {
  assert.deepEqual(checkEligibility([], { visibleMarkText: "Text" }, {}, true, false, "output"),
    { ok: false, reasonKey: "export.needImages" });
  assert.deepEqual(checkEligibility([photo("a.png")], { visibleMarkText: "" }, {}, false, false, "output"),
    { ok: false, reasonKey: "export.needWatermark" });
  assert.deepEqual(checkEligibility([photo("a.png")], { visibleMarkText: "Text" }, {}, false, false, " "),
    { ok: false, reasonKey: "export.needFolder" });
});
