/** Synthetic native boundary for browser-only integration tests. Never shipped to the app. */
export function fixtureNativeBridge() {
  const canvas = document.createElement("canvas");
  canvas.width = 640; canvas.height = 420;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#b8b8b8"; ctx.fillRect(0, 0, 640, 420);
  const source = canvas.toDataURL("image/png");
  let callback = 0;
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main" } },
    transformCallback: () => ++callback,
    unregisterCallback: () => {},
    convertFileSrc: () => source,
    invoke: async (command, args) => {
      if (command === "load_optional_latin_bold_font") return null;
      if (command.startsWith("plugin:event|")) return 1;
      if (command === "render_preset_preview") return "fixture-preview.png";
      if (command === "load_watermark_image_bytes") {
        if (args.path.includes("missing")) throw new Error("Missing test logo");
        await new Promise(resolve => setTimeout(resolve, args.path.includes("slow") ? 250 : 10));
        const pixel = args.path.includes("blue") ? [20, 50, 240, 255] : [240, 40, 20, 255];
        return { rgba: Array.from({ length: 40 * 20 }, () => pixel).flat(), width: 40, height: 20, originalWidth: 400, originalHeight: 200 };
      }
      if (command === "process_batch") {
        window.qaCalls ??= [];
        window.qaCalls.push({ path: args.imagePaths[0], text: args.visibleConfig.visibleMarkText });
        await new Promise(resolve => setTimeout(resolve, 100));
        if (args.imagePaths[0] === window.qaFailPath) throw new Error("Injected export failure");
        return [{ sourcePath: args.imagePaths[0], outputPath: "/fixture/output/result.png", success: true }];
      }
      if (command === "estimate_file_size") return 123456;
      if (command === "plan_export") return args.imagePaths.map(path => ({ sourcePath: path, outputPath: "/fixture/output/" + path.split("/").pop() }));
      throw new Error("Unmocked native command: " + command);
    },
  };
}

export const loadedFixture = `(async () => {
  const { useLumarkStore: store } = await import('/src/lib/store.ts');
  window.qaStore = store;
  store.setState({ images: Array.from({ length: 100 }, (_, index) => ({
    path: '/fixture/image-' + index + '.png', name: 'Sample-' + index + '.png', width: 640, height: 420,
    size: 120000, status: 'pending', thumbnailPath: 'cached-' + index + '.png', previewPath: 'cached-preview.png'
  })), selectedImagePath: '/fixture/image-0.png', selectedPaths: new Set(), stripCollapsed: false });
  store.getState().setVisibleConfig({ visibleMarkText: 'Lumark TEST', fontSize: 72 });
  store.getState().setExportConfig({ outputDir: '/fixture/output' });
})()`;


/** Exercise actual React effects and queue controls against the synthetic IPC boundary. */
export async function checkLoadedInteractions() {
  const { usePreviewAssets } = await import('/src/lib/previewAssets.ts');
  const { translate } = await import('/src/lib/i18n.ts');
  const store = window.qaStore;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function until(predicate, label) {
    for (let attempt = 0; attempt < 100; attempt++) { if (predicate()) return; await sleep(30); }
    throw new Error("Timed out: " + label);
  }
  function assert(condition, message) { if (!condition) throw new Error(message); }
  function click(key) {
    const label = translate(store.getState().settings.language, key);
    const button = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === label);
    assert(button && !button.disabled, "Missing enabled control: " + label);
    button.click();
  }
  function pixels() {
    const canvas = document.querySelector('canvas[title]');
    assert(canvas && canvas.width === 640, "Missing live canvas");
    return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  }
  const rail = document.querySelector('main ul').closest('.scroll-y');
  rail.scrollTop = rail.scrollHeight;
  await sleep(250);
  assert(document.querySelectorAll('canvas').length < 40, 'Visited offscreen rows remained mounted');
  assert(document.querySelector('button[title="Sample-99.png"]'), 'Last virtual row did not mount');
  rail.scrollTop = 0;
  store.getState().setStripCollapsed(true);
  await sleep(250);
  assert(document.querySelectorAll('canvas').length < 50, 'Collapsed rail is not bounded');
  store.getState().setStripCollapsed(false);
  await sleep(150);
  store.getState().setLogoPath('slow-red.png');
  store.getState().setImageWatermarkConfig({ enabled: true });
  await sleep(40);
  store.getState().setLogoPath('blue.png');
  await until(() => usePreviewAssets.getState().status === 'ready', 'replacement logo');
  await sleep(350);
  assert(usePreviewAssets.getState().path === 'blue.png', 'Stale logo load replaced latest asset');
  assert(pixels().some((value,index,array) => index % 4 === 0 && array[index+2] > value + 100), 'Blue replacement was not repainted');
  store.getState().setLogoPath('missing.png');
  await until(() => usePreviewAssets.getState().status === 'error', 'missing logo error');
  await sleep(60);
  assert(document.body.textContent.includes(translate(store.getState().settings.language, 'imageWm.relink')), 'Missing relink guidance');
  store.getState().setLogoPath('blue.png');
  await until(() => usePreviewAssets.getState().status === 'ready', 'logo recovery');
  await sleep(100);
  assert(pixels().some((value,index,array) => index % 4 === 0 && array[index+2] > value + 100), 'Recovered logo did not repaint');
  store.getState().setVisibleConfig({ color: 'invalid' });
  await sleep(100);
  assert(document.body.textContent.includes('Invalid visible watermark settings'), 'Invalid settings did not surface a render error');
  store.getState().setVisibleConfig({ color: '#ffffff' });
  await sleep(100);
  assert(!document.body.textContent.includes('Invalid visible watermark settings'), 'Render error did not recover');
  store.getState().setImageWatermarkConfig({ enabled: false });
  store.getState().setLogoPath('');
  store.setState({ images: store.getState().images.slice(0,3) });
  store.getState().setVisibleConfig({ visibleMarkText: 'START' });
  window.qaCalls = []; window.qaFailPath = store.getState().images[1].path;
  await sleep(100);
  click('action.export');
  await until(() => store.getState().exportRun.active, 'export start');
  store.getState().setVisibleConfig({ visibleMarkText: 'NEXT RUN' });
  await until(() => !store.getState().exportRun.active, 'export finish');
  assert(store.getState().exportRun.results.map(r=>r.success).join() === 'true,false,true', 'Earlier results lost');
  assert(window.qaCalls.every(call=>call.text === 'START'), 'Active queue settings changed');
  store.getState().setSidebarPanel('output');
  await sleep(150);
  window.qaFailPath = '';
  click('export.retryFailed');
  await until(() => !store.getState().exportRun.active, 'retry finish');
  assert(window.qaCalls.length === 4 && window.qaCalls[3].text === 'START', 'Retry did not retain snapshot or repeated successful files');
  assert(store.getState().exportRun.results.every(r=>r.success), 'Retry results incomplete');
  store.getState().setSidebarPanel('workspace');
  await sleep(100);
  click('action.export');
  await sleep(30);
  click('export.cancel');
  await until(() => !store.getState().exportRun.active, 'cancel finish');
  const results = store.getState().exportRun.results;
  assert(results.length === 3 && results[0].success && results.slice(1).every(r=>r.cancelled), 'Cancellation lost or processed pending items');
  return 'Logo replacement/recovery, frozen queue, failure retention, retry, cancellation passed';
}
