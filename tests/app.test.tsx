import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";

const files = ["snow.jpg", "night.jpg", "forest.jpg"].map((name) => `C:\\Pictures\\${name}`);
const invoke = vi.hoisted(() => vi.fn());
const drop = vi.hoisted(() => ({ listener: (_: { payload: unknown }) => {} }));

vi.mock("@tauri-apps/api/core", () => ({
  invoke,
  convertFileSrc: (path: string) => path,
  Channel: class {
    onmessage = (_: unknown) => {};
  },
}));
vi.mock("@tauri-apps/api/webview", () => ({
  getCurrentWebview: () => ({
    onDragDropEvent: async (listener: typeof drop.listener) => {
      drop.listener = listener;
      return () => {};
    },
  }),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: async ({ directory }: { directory?: boolean }) => (directory ? "C:\\Out" : files),
  save: async () => null,
}));
// jsdom has no canvas. What gets painted is covered by check:parity.
vi.mock("../src/lib/sampleScenes", () => ({
  SCENE_IDS: ["bright", "dark", "busy"],
  paintScene: () => ({ data: new Uint8Array(24), width: 3, height: 2 }),
}));
vi.mock("../src/lib/pixels", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/pixels")>()),
  loadPixels: async () => ({ data: new Uint8Array(24), width: 3, height: 2 }),
  paintMarks: vi.fn(),
}));
HTMLCanvasElement.prototype.getContext = () => null;

/** A different brightness for every picture. */
const toneMap = (i: number) => [1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 20 + i, 0];

let skipped: { path: string; reason: string }[] = [];

beforeEach(() => {
  skipped = [];
  invoke.mockReset();
  invoke.mockImplementation(async (command: string, args: Record<string, never>) => {
    if (command === "load_images") {
      const paths = args.paths as string[];
      const items = paths.map((path, i) => ({
        path,
        name: path.split("\\").pop(),
        size: 1000,
        width: 3000,
        height: 2000,
        status: "pending",
        thumbnailPath: `${path}.thumb`,
        previewPath: `${path}.preview`,
        toneMap: toneMap(i),
      }));
      return { items, skipped };
    }
    if (command === "process_batch") {
      const paths = args.imagePaths as string[];
      return paths.map((sourcePath) => ({ sourcePath, outputPath: "out.png", success: true }));
    }
    return null;
  });
});

async function open() {
  vi.resetModules();
  const { App } = await import("../src/App");
  render(<App />);
  return userEvent.setup();
}

const exportButton = () => screen.getByRole("button", { name: "Export" });
const batchCalls = () => invoke.mock.calls.filter(([command]) => command === "process_batch");

it("goes from an empty window to a protected batch", async () => {
  const user = await open();
  await user.type(screen.getByLabelText("Your mark"), "© Snow Studio{Enter}");

  // The words typed on the first screen are already on the pictures.
  expect(await screen.findByRole("textbox", { name: "Text" })).toHaveProperty(
    "value",
    "© Snow Studio"
  );
  expect(screen.getByText("3 images")).toBeTruthy();
  expect(exportButton()).toHaveProperty("disabled", true);

  await user.click(screen.getByRole("button", { name: "Choose" }));
  await waitFor(() => expect(exportButton()).toHaveProperty("disabled", false));
  await user.click(exportButton());

  await waitFor(() => expect(batchCalls()).toHaveLength(1));
  expect(batchCalls()[0][1]).toMatchObject({
    imagePaths: files,
    visibleConfig: { visibleMarkText: "© Snow Studio", ink: "auto", position: "bottom-right" },
    visibleOverrides: {},
    exportConfig: { outputDir: "C:\\Out" },
  });
  expect(await screen.findByText(/Exported 3 images/)).toBeTruthy();
});

it("sends images with their own mark in the same batch", async () => {
  const user = await open();
  await user.type(screen.getByLabelText("Your mark"), "Mine{Enter}");
  await user.click(await screen.findByRole("button", { name: "Global" }));
  await user.click(screen.getByRole("radio", { name: "Red stamp" }));
  await user.click(screen.getByRole("button", { name: "Choose" }));
  await user.click(exportButton());

  await waitFor(() => expect(batchCalls()).toHaveLength(1));
  const args = batchCalls()[0][1];
  expect(args.visibleConfig.ink).toBe("auto");
  expect(Object.keys(args.visibleOverrides)).toEqual([files[0]]);
  expect(args.visibleOverrides[files[0]]).toMatchObject({
    visibleMarkText: "Mine",
    ink: "fixed",
    color: "#D92D20",
  });
});

it("previews each image with its own style and tone map", async () => {
  const user = await open();
  const { paintMarks } = await import("../src/lib/pixels");
  await user.type(screen.getByLabelText("Your mark"), "Mine{Enter}");
  await user.click(await screen.findByTitle("night.jpg"));
  await user.click(screen.getByRole("button", { name: "Global" }));
  await user.click(screen.getByRole("radio", { name: "Red stamp" }));

  const preview = screen.getByRole("application");
  const last = () =>
    vi.mocked(paintMarks).mock.calls.filter(([canvas]) => canvas === preview).at(-1)!;
  await waitFor(() => expect(last()[2]).toMatchObject({ color: "#D92D20", ink: "fixed" }));
  expect([...last()[4]!]).toEqual(toneMap(1));

  await user.click(screen.getByTitle("forest.jpg"));
  await waitFor(() => expect([...last()[4]!]).toEqual(toneMap(2)));
  expect(last()[2]).toMatchObject({ ink: "auto" });
});

it("recovers when a text that was too large gets shorter", async () => {
  const user = await open();
  const { paintMarks } = await import("../src/lib/pixels");
  vi.mocked(paintMarks).mockImplementation((_canvas, _pixels, config) => {
    if (config.visibleMarkText.length > 5) throw "The text is too long for this size.";
  });
  try {
    await user.type(screen.getByLabelText("Your mark"), "Too long{Enter}");
    expect((await screen.findByRole("alert")).textContent).toContain("Shorten it");
    expect(screen.queryByRole("application")).toBeNull();
    await waitFor(() =>
      expect(screen.getByTitle("snow.jpg").querySelector("canvas")!.hidden).toBe(true)
    );

    const text = screen.getByRole("textbox", { name: "Text" });
    await user.clear(text);
    await user.type(text, "Mine");
    expect(await screen.findByRole("application")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    // The thumbnails come back too.
    const thumb = screen.getByTitle("snow.jpg").querySelector("canvas")!;
    await waitFor(() => expect(thumb.hidden).toBe(false));
  } finally {
    vi.mocked(paintMarks).mockReset();
  }
});

it("ignores an earlier import that finishes after a later one", async () => {
  const user = await open();
  const { useLumarkStore } = await import("../src/lib/store");
  await user.type(screen.getByLabelText("Your mark"), "Mine{Enter}");
  await screen.findByTitle("night.jpg");

  const finish: ((preview: string) => void)[] = [];
  invoke.mockImplementation(
    (_command: string, args: { paths: string[] }) =>
      new Promise((resolve) => {
        const [path] = args.paths;
        finish.push((previewPath) =>
          resolve({ items: [{ path, name: "night.jpg", previewPath, toneMap: [] }], skipped: [] })
        );
      })
  );
  const again = { payload: { type: "drop", paths: [files[1]] } };
  act(() => {
    drop.listener(again);
    drop.listener(again);
  });
  await waitFor(() => expect(finish).toHaveLength(2));
  await act(async () => finish[1]("new"));
  await act(async () => finish[0]("old"));
  const night = useLumarkStore.getState().images.find((image) => image.path === files[1]);
  expect(night?.previewPath).toBe("new");
});

it("keeps the center of a dragged mark on the picture", async () => {
  const user = await open();
  const { useLumarkStore } = await import("../src/lib/store");
  await user.type(screen.getByLabelText("Your mark"), "Mine{Enter}");
  const canvas = await screen.findByRole("application");
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 300, 200);
  canvas.setPointerCapture = () => {};
  canvas.hasPointerCapture = () => false;
  fireEvent.pointerDown(canvas, { button: 0, clientX: 150, clientY: 100 });
  fireEvent.pointerMove(canvas, { clientX: 900, clientY: -500 });
  fireEvent.pointerUp(canvas);
  expect(useLumarkStore.getState().visibleConfig.position).toEqual({ custom: { x: 1, y: 0 } });
});

it("says why a text cannot be exported", async () => {
  const user = await open();
  await user.type(screen.getByLabelText("Your mark"), "Mine{Enter}");
  await user.click(await screen.findByRole("button", { name: "Choose" }));
  const text = screen.getByRole("textbox", { name: "Text" });
  await user.clear(text);
  await user.type(text, "한글");

  expect((await screen.findByRole("alert")).textContent).toContain("한글");
  expect(text.getAttribute("aria-invalid")).toBe("true");
  expect(exportButton()).toHaveProperty("disabled", true);
});

it("walks through images and looks with the arrow keys", async () => {
  const user = await open();
  await user.type(screen.getByLabelText("Your mark"), "Mine{Enter}");
  const strip = await screen.findByRole("list", { name: "Images" });
  const current = () => within(strip).getByRole("button", { current: true }).title;

  act(() => within(strip).getByTitle("snow.jpg").focus());
  await user.keyboard("{ArrowDown}");
  expect(current()).toBe("night.jpg");
  expect(document.activeElement).toBe(within(strip).getByTitle("night.jpg"));
  await user.keyboard("{Delete}");
  expect(current()).toBe("forest.jpg");
  expect(document.activeElement).toBe(within(strip).getByTitle("forest.jpg"));

  act(() => screen.getByRole("radio", { name: "Signature" }).focus());
  await user.keyboard("{ArrowRight}{ArrowRight}");
  expect(screen.getByRole("radio", { name: "Centered", checked: true })).toBe(
    document.activeElement
  );
});

it("never applies a preset with an unfilled token", async () => {
  const user = await open();
  await user.click(screen.getByRole("button", { name: "Presets" }));
  const row = screen.getByText("Portfolio").closest("li")!;
  await user.click(within(row).getByRole("button", { name: "Fill in: Name" }));

  // The button leads to the empty field instead.
  const field = screen.getByLabelText("Name");
  expect(document.activeElement).toBe(field);
  await user.type(field, "Alex Snow");
  await user.click(within(row).getByRole("button", { name: "Apply" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Your mark")).toHaveProperty("value", "© Alex Snow")
  );
});

it("reports files that could not be opened", async () => {
  skipped = [{ path: "C:\\Pictures\\broken.jpg", reason: "Not a supported image: bad header" }];
  const user = await open();
  await user.click(screen.getByRole("button", { name: "Browse files" }));
  expect(await screen.findByText(/Could not open broken\.jpg — Lumark cannot read this/)).toBeTruthy();
});
