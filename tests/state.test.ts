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


const profile = () => ({ name: "Example", visibleConfig: store.getState().visibleConfig,
  imageWatermarkConfig: store.getState().imageWatermarkConfig,
  invisibleConfig: store.getState().invisibleConfig, tokenValues: store.getState().tokenValues });

test("legacy profiles apply atomically and clear unrelated logo and overrides", () => {
  store.getState().setLogoPath("previous.png");
  store.getState().setImageOverride("a.png", { visibleMarkText: "old" });
  let notifications = 0;
  const unsubscribe = store.subscribe(() => { notifications++; });
  store.getState().applyProfile(profile());
  unsubscribe();
  assert.equal(notifications, 1);
  assert.equal(store.getState().logoPath, "");
  assert.deepEqual(store.getState().imageOverrides, {});
});

test("invalid profiles leave every setting unchanged", () => {
  const before = store.getState();
  for (const patch of [{ version: 9 }, { visibleConfig: { ...before.visibleConfig, fontSize: 1e9 } },
    { tokenValues: { name: "Incomplete" } }, { imageWatermarkConfig: { ...before.imageWatermarkConfig, position: "elsewhere" } }]) {
    assert.throws(() => before.applyProfile({ ...profile(), ...patch }));
    assert.equal(store.getState(), before);
  }
});

test("versioned profiles retain local logo references and custom placement", () => {
  store.getState().applyProfile({ ...profile(), version: 1, logoPath: "logo.png",
    imageWatermarkConfig: { ...store.getState().imageWatermarkConfig, position: { custom: { x: -0.2, y: 1.2 } } } });
  assert.equal(store.getState().logoPath, "logo.png");
  assert.deepEqual(store.getState().imageWatermarkConfig.position, { custom: { x: -0.2, y: 1.2 } });
});

const { runExportQueue, effectiveFormat } = await import("../src/lib/exportQueue");
const snapshot = () => ({ items: ["a", "b", "c"].map(path => ({ path, config: structuredClone(store.getState().visibleConfig) })),
  imageWatermarkConfig: store.getState().imageWatermarkConfig, logoPath: "",
  invisibleConfig: store.getState().invisibleConfig, exportConfig: store.getState().exportConfig });

test("later transport failure preserves earlier success and continues the queue", async () => {
  const seen: string[] = [];
  const result = await runExportQueue(snapshot(), async item => {
    if (item.path === "b") throw new Error("transport unavailable");
    return [{ sourcePath: item.path, outputPath: item.path + ".png", success: true }];
  }, () => false, result => { seen.push(result.sourcePath); }, "cancelled");
  assert.deepEqual(result.map(r => r.success), [true, false, true]);
  assert.deepEqual(seen, ["a", "b", "c"]);
});

test("cancellation finishes the current image and records every pending image", async () => {
  let cancel = false;
  let calls = 0;
  const result = await runExportQueue(snapshot(), async item => {
    calls++; cancel = true;
    return [{ sourcePath: item.path, outputPath: item.path + ".png", success: true }];
  }, () => cancel, () => {}, "cancelled");
  assert.equal(calls, 1);
  assert.equal(result[0].success, true);
  assert.deepEqual(result.slice(1).map(r => r.cancelled), [true, true]);
});

test("empty, mismatched, and pathless success responses become failures", async () => {
  const result = await runExportQueue(snapshot(), async item => item.path === "a" ? [] :
    [{ sourcePath: item.path === "b" ? "wrong" : item.path, outputPath: "", success: true }],
    () => false, () => {}, "cancelled");
  assert.ok(result.every(r => !r.success && r.error));
});

test("hidden embedding uses PNG only when a message is actually active", () => {
  const config = { ...store.getState().exportConfig, format: "jpg" as const };
  const hidden = { enabled: true, mode: "embed" as const, hiddenMarkText: "hello" };
  assert.equal(effectiveFormat(config, hidden), "png");
  assert.equal(effectiveFormat(config, { ...hidden, hiddenMarkText: " " }), "jpg");
  assert.equal(effectiveFormat(config, { ...hidden, mode: "extract" }), "jpg");
});

const { BoundedCache } = await import("../src/lib/boundedCache");
test("thumbnail buffers evict least recently used entries within their byte budget", () => {
  const cache = new BoundedCache<string>(8);
  cache.set("a", "A", 4); cache.set("b", "B", 4);
  assert.equal(cache.get("a"), "A");
  cache.set("c", "C", 4);
  assert.equal(cache.get("b"), undefined);
  assert.equal(cache.bytes, 8);
  cache.set("a", "Too big", 9);
  assert.equal(cache.get("a"), undefined);
  assert.equal(cache.bytes, 4);
});


test("persisted numeric ranges and malformed colors recover to usable defaults", async () => {
  store.getState().setVisibleConfig({ fontSize: 1e9, opacity: -5, color: "🧪", rotation: Infinity });
  await store.persist.rehydrate();
  const result = store.getState().visibleConfig;
  assert.equal(result.fontSize, store.getInitialState().visibleConfig.fontSize);
  assert.equal(result.opacity, store.getInitialState().visibleConfig.opacity);
  assert.equal(result.color, store.getInitialState().visibleConfig.color);
  assert.equal(result.rotation, store.getInitialState().visibleConfig.rotation);
});

const { translate } = await import("../src/lib/i18n");
test("new batch and recovery guidance exists in every supported locale", () => {
  for (const language of ["en", "ja", "zh-TW", "zh-CN"] as const)
    for (const key of ["export.cancel", "export.cancelling", "export.cancelled", "export.retryFailed", "export.snapshotHint", "output.plan", "output.keepBoth", "imageWm.relink"])
      {
        assert.notEqual(translate(language, key), key);
        if (language !== "en") assert.notEqual(translate(language, key), translate("en", key));
      }
});
