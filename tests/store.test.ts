import { beforeEach, expect, it, vi } from "vitest";
import type { ImageItem } from "../src/lib/types";

/** Start the app's store again, as a restart would. */
async function restart() {
  vi.resetModules();
  return (await import("../src/lib/store")).useLumarkStore;
}

const image = (path: string): ImageItem => ({
  path,
  name: path,
  size: 1,
  width: 3,
  height: 2,
  status: "pending",
  toneMap: new Uint8Array(),
});

const persist = (state: object) =>
  localStorage.setItem("lumark.store.v1", JSON.stringify({ state, version: 1 }));

beforeEach(() => localStorage.clear());

it("starts with automatic ink", async () => {
  const store = await restart();
  expect(store.getState().visibleConfig).toMatchObject({ ink: "auto", position: "bottom-right" });
});

it("keeps the color of settings saved before automatic ink existed", async () => {
  persist({ visibleConfig: { visibleMarkText: "Mine", color: "#123456", opacity: 40 } });
  const store = await restart();
  expect(store.getState().visibleConfig).toMatchObject({
    ink: "fixed",
    color: "#123456",
    visibleMarkText: "Mine",
  });
});

it("translates the tile spacing of older settings once", async () => {
  persist({ visibleConfig: { tile: { enabled: true, spacing: 200 } } });
  const store = await restart();
  expect(store.getState().visibleConfig.tile).toEqual({ enabled: true, spacing: 110 });
  store.getState().setVisibleConfig({ opacity: 50 });
  expect((await restart()).getState().visibleConfig.tile.spacing).toBe(110);
});

it("takes the new preview of a picture that is opened again", async () => {
  const store = await restart();
  const { addImages, setImageOverride } = store.getState();
  addImages([image("a"), image("b")]);
  setImageOverride("a", { opacity: 10 });
  addImages([{ ...image("a"), previewPath: "new.jpg", toneMap: new Uint8Array([9]) }]);
  const state = store.getState();
  expect(state.images.map((i) => i.path)).toEqual(["a", "b"]);
  expect(state.images[0]).toMatchObject({ previewPath: "new.jpg", toneMap: new Uint8Array([9]) });
  expect(state.imageOverrides.a).toEqual({ opacity: 10 });
});

it("restores positions and repairs broken ones", async () => {
  persist({
    visibleConfig: { position: { custom: { x: "a", y: 1 } } },
    imageWatermarkConfig: { position: { custom: { x: 0.2, y: 0.7 } } },
  });
  const state = (await restart()).getState();
  expect(state.visibleConfig.position).toBe("bottom-right");
  // The logo used to jump back to the corner at every start.
  expect(state.imageWatermarkConfig.position).toEqual({ custom: { x: 0.2, y: 0.7 } });
});

it("stamps today's date, not the day of an earlier session", async () => {
  persist({ tokenValues: { name: "Snow", date: "2020-01-01" } });
  const { tokenValues } = (await restart()).getState();
  expect(tokenValues.name).toBe("Snow");
  expect(tokenValues.date).not.toBe("2020-01-01");
});

it("keeps custom presets across restarts until they are deleted", async () => {
  const preset = {
    id: "custom-1",
    name: "Mine",
    category: "custom" as const,
    visibleTemplate: "© Mine",
    hiddenTemplate: "",
    isBuiltIn: false,
  };
  (await restart()).getState().addCustomPreset(preset);
  const store = await restart();
  expect(store.getState().customPresets).toEqual([preset]);
  store.getState().removeCustomPreset("custom-1");
  expect((await restart()).getState().customPresets).toEqual([]);
});

it("removing an image selects its neighbour and forgets it everywhere", async () => {
  const store = await restart();
  const { addImages, selectImage, toggleMultiSelect, setImageOverride, removeImage } =
    store.getState();
  addImages(["a", "b", "c"].map(image));
  selectImage("b");
  toggleMultiSelect("b");
  setImageOverride("b", { opacity: 10 });
  removeImage("b");
  const state = store.getState();
  expect(state.selectedImagePath).toBe("c");
  expect(state.selectedPaths.size).toBe(0);
  expect(state.imageOverrides).toEqual({});
});
