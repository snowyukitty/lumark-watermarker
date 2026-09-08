import { fixtureNativeBridge, loadedFixture, checkLoadedInteractions } from "./ui-fixture.mjs";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const appUrl = process.env.LUMARK_URL ?? "http://127.0.0.1:19993/";
const shouldStartVite = !process.env.LUMARK_URL;
const coldStart = process.env.LUMARK_COLD_START === "1";
const testContextReset = process.env.LUMARK_TEST_CONTEXT_RESET === "1";
let contextResetInjected = false;
const pnpm = "pnpm";
const screenshotDir = process.env.LUMARK_SCREENSHOT_DIR;
const forceTheme = process.env.LUMARK_FORCE_THEME;
const screenshotSet = process.env.LUMARK_SCREENSHOT_SET;

const viewports = [
  { width: 960, height: 600 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

const screens = [
  { name: "workspace-visible", panel: "Workspace" },
  { name: "workspace-hidden", panel: "Workspace", expand: "Hidden mark", loaded: true },
  { name: "presets", panel: "Presets" },
  { name: "output", panel: "Output" },
  { name: "settings", panel: "Settings" },
  { name: "workspace-loaded", panel: "Workspace", loaded: true },
  { name: "output-loaded", panel: "Output", loaded: true },
];

class CdpProtocolError extends Error {}

async function evaluate(cdp, expression) {
  let result;
  try {
    result = await cdp.send("Runtime.evaluate", {
      // Keep asynchronous fixture evaluations rooted until their result arrives.
      expression: `globalThis.__lumarkQaEvaluation = (${expression})`,
      awaitPromise: true, returnByValue: true,
    });
  } catch (error) {
    error.message += `; evaluation: ${expression.slice(0, 160)}`;
    throw error;
  }
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}

async function getFreeTcpPort() {
  return await new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

// Use an OS-selected port by default. Windows machines often reserve
// blocks of ports for Hyper-V / WSL, and GitHub runner images can differ
// from local dev boxes. CHROME_DEBUG_PORT remains available for debugging.
const debugPort = process.env.CHROME_DEBUG_PORT
  ? Number(process.env.CHROME_DEBUG_PORT)
  : await getFreeTcpPort();

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
  ].filter(Boolean);

  return candidates.find((candidate) => existsSync(candidate));
}

async function waitForHttp(url, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Keep waiting.
    }
    await delay(250);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.events = new Map();
  }

  async open() {
    if (typeof WebSocket === "undefined") {
      throw new Error("Node WebSocket API is unavailable. Use Node 22+ or run manual screenshot QA.");
    }

    this.socket = new WebSocket(this.wsUrl);
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new CdpProtocolError(message.error.message));
        else resolve(message.result);
        return;
      }

      const listeners = this.events.get(message.method) ?? [];
      for (const listener of listeners) listener(message.params);
    });

    await new Promise((resolve, reject) => {
      this.socket.addEventListener("open", resolve, { once: true });
      this.socket.addEventListener("error", reject, { once: true });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    this.socket.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
  }

  once(method, timeoutMs = 6000) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`Timed out waiting for ${method}`));
      }, timeoutMs);
      const listener = (params) => {
        clearTimeout(timeout);
        this.events.set(
          method,
          (this.events.get(method) ?? []).filter((item) => item !== listener)
        );
        resolve(params);
      };
      this.events.set(method, [...(this.events.get(method) ?? []), listener]);
    });
  }

  close() {
    this.socket?.close();
  }
}

async function getPageDebuggerUrl() {
  const newTarget = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, {
    method: "PUT",
  }).catch(() => null);
  if (newTarget?.ok) {
    const data = await newTarget.json();
    if (data.webSocketDebuggerUrl) return data.webSocketDebuggerUrl;
  }

  const list = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
  if (!list.ok) throw new Error("Chrome page target list did not respond.");
  const targets = await list.json();
  const page = targets.find((target) => target.type === "page" && target.webSocketDebuggerUrl);
  if (!page) throw new Error("No Chrome page target was available for DOM checks.");
  return page.webSocketDebuggerUrl;
}

async function evaluateOverflow(cdp, viewport, screen) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const loaded = cdp.once("Page.loadEventFired", 20000);
  await cdp.send("Page.navigate", { url: `${appUrl}?ui-overflow=${Date.now()}` });
  await loaded;
  for (let attempt = 0; attempt < 200; attempt++) {
    if (await evaluate(cdp, `!!document.querySelector('button[title="Workspace"]')`)) break;
    await delay(100);
  }

  if (forceTheme === "light" || forceTheme === "dark") {
    await cdp.send("Runtime.evaluate", {
      expression: `document.documentElement.setAttribute('data-theme', '${forceTheme}')`,
    });
    await delay(150);
  }

  if (screen.loaded && testContextReset && !contextResetInjected) {
    contextResetInjected = true;
    await evaluate(cdp, `(async () => {
      setTimeout(() => location.reload(), 30);
      await new Promise(resolve => setTimeout(resolve, 2000));
    })()`);
  }
  if (screen.loaded) await evaluate(cdp, loadedFixture);
  await evaluate(cdp, `(() => {
    const button = document.querySelector('button[title="${screen.panel}"]');
    if (!button) throw new Error('Missing navigation target: ${screen.panel}; ' + document.body.innerText.slice(0,300));
    button.click();
  })()`);
  await delay(350);
  await evaluate(cdp, `(() => {
    if (!document.querySelector('button[title="${screen.panel}"].rail-item-active')) throw new Error('Navigation did not reach ${screen.panel}');
  })()`);
  if (screen.expand) {
    await evaluate(cdp, `(() => {
      const button = [...document.querySelectorAll('button')].find(b => [...b.querySelectorAll('span')].some(s => s.textContent.trim() === '${screen.expand}'));
      if (!button) throw new Error('Missing section: ${screen.expand}');
      button.click();
    })()`);
    await delay(200);
  }
  if (screen.name === "workspace-loaded") {
    await delay(900);
    await evaluate(cdp, `(() => {
      const canvas = document.querySelector('canvas[title]');
      if (!canvas || canvas.width !== 640) throw new Error('Loaded editor did not render');
      const pixels = canvas.getContext('2d').getImageData(0,0,640,420).data;
      if (!pixels.some((v,i) => i % 4 !== 3 && v !== 184)) throw new Error('WASM watermark was not painted');
      if (document.querySelectorAll('canvas').length > 40) throw new Error('Offscreen thumbnails remain mounted');
    })()`);
  }

  if (screen.name === "workspace-loaded" && viewport.width === 1280) {
    console.log(await evaluate(cdp, `(${checkLoadedInteractions.toString()})()`));
  }

  const result = await cdp.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const nodes = Array.from(document.querySelectorAll('body *'));
      return nodes
        .map((el) => {
          if (!(el instanceof HTMLElement)) return null;
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          if (style.display === 'none' || style.visibility === 'hidden') return null;
          if (rect.width < 1 || rect.height < 1) return null;
          const delta = el.scrollWidth - el.clientWidth;
          if (delta <= 2) return null;
          const text = (el.innerText || el.value || el.getAttribute('aria-label') || '')
            .replace(/\\s+/g, ' ')
            .trim()
            .slice(0, 120);
          return {
            tag: el.tagName.toLowerCase(),
            className: String(el.className || '').slice(0, 180),
            text,
            clientWidth: el.clientWidth,
            scrollWidth: el.scrollWidth,
            delta
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.delta - a.delta)
        .slice(0, 25);
    })()`,
  });

  return result.result.value ?? [];
}

async function captureViewportScreenshot(cdp, viewport, screenName) {
  if (!screenshotDir) return;

  let filename;
  if (screenshotSet === "ui-v3") {
    if (screenName === "workspace-visible") {
      filename = `ui-v3-empty-${viewport.width}x${viewport.height}.png`;
    } else if (
      screenName === "presets" &&
      viewport.width === 1280 &&
      viewport.height === 800
    ) {
      filename = "ui-v3-presets-1280x800.png";
    } else if (
      screenName === "settings" &&
      viewport.width === 1280 &&
      viewport.height === 800
    ) {
      filename = "ui-v3-settings-1280x800.png";
    } else {
      return;
    }
  } else {
    if (screenName !== "workspace-visible") return;
    const themePart = forceTheme ? `-${forceTheme}` : "";
    filename = `ui-v2-${viewport.width}x${viewport.height}${themePart}.png`;
  }

  mkdirSync(screenshotDir, { recursive: true });
  const shot = await cdp.send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  writeFileSync(join(screenshotDir, filename), Buffer.from(shot.data, "base64"));
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } else {
    child.kill();
  }
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    delay(2500),
  ]);
}

async function removeProfileDir(path) {
  const target = resolve(path);
  if (dirname(target) !== resolve(tmpdir()) || !basename(target).startsWith("lumark-ui-overflow-")) {
    throw new Error("Refusing to remove an unexpected browser profile directory");
  }
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      rmSync(path, { recursive: true, force: true });
      return;
    } catch (error) {
      if (error.code !== "EBUSY" && error.code !== "ENOTEMPTY") throw error;
      await delay(300);
    }
  }
}

let vite;
let chrome;
let profileDir;

try {
  if (shouldStartVite) {
    vite = spawn(
      process.platform === "win32" ? "cmd.exe" : pnpm,
      process.platform === "win32"
        ? ["/d", "/s", "/c", "pnpm dev --host 127.0.0.1 --port 19993 --strictPort" + (coldStart ? " --force" : "")]
        : ["dev", "--host", "127.0.0.1", "--port", "19993", "--strictPort", ...(coldStart ? ["--force"] : [])],
      {
        cwd: root,
        stdio: "pipe",
        windowsHide: true,
      }
    );
    await waitForHttp(appUrl);
  } else {
    await waitForHttp(appUrl);
  }

  const chromePath = findChrome();
  if (!chromePath) {
    console.log("Chrome or Edge was not found. Run the manual overflow checklist instead.");
    process.exitCode = 2;
  } else {
    console.log(`Starting browser overflow check on CDP port ${debugPort}: ${chromePath}`);
    profileDir = mkdtempSync(join(tmpdir(), "lumark-ui-overflow-"));
    chrome = spawn(
      chromePath,
      [
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        `--remote-debugging-port=${debugPort}`,
        `--user-data-dir=${profileDir}`,
        "--window-size=1280,800",
        "about:blank",
      ],
      { stdio: "ignore", windowsHide: true }
    );
    let chromeExit = null;
    chrome.once("exit", (code, signal) => {
      chromeExit = `code=${code ?? "null"} signal=${signal ?? "null"}`;
    });

    await waitForHttp(`http://127.0.0.1:${debugPort}/json/version`).catch((err) => {
      if (chromeExit) {
        throw new Error(
          `Browser exited before DevTools became available (${chromeExit}). ${err.message}`
        );
      }
      throw err;
    });
    const cdp = new CdpClient(await getPageDebuggerUrl());
    await cdp.open();
    await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: `(${fixtureNativeBridge.toString()})()` });
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    const runtimeErrors = [];
    cdp.events.set("Runtime.exceptionThrown", [(event) => runtimeErrors.push(event.exceptionDetails.exception?.description ?? event.exceptionDetails.text)]);

    let total = 0;
    for (const viewport of viewports) {
      for (const screen of screens) {
        console.log(`Checking ${viewport.width}x${viewport.height} ${screen.name}`);
        let overflows;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            overflows = await evaluateOverflow(cdp, viewport, screen);
            break;
          } catch (error) {
            // A cold Vite dependency optimization can reload the page while
            // CDP awaits a fixture import. Repeat the entire case on the new
            // document; never swallow a product assertion or skip a check.
            const reset = error instanceof CdpProtocolError && /Promise was collected|Execution context was destroyed|Cannot find context with specified id|Inspected target navigated or closed/.test(error.message);
            if (!reset || attempt === 2) throw error;
            console.log(`Document reloaded; restarting complete case (${attempt + 1}/2): ${error.message}`);
            await delay(500);
          }
        }
        await captureViewportScreenshot(cdp, viewport, screen.name);
        if (overflows.length > 0) {
          total += overflows.length;
          console.log(`\n${viewport.width}x${viewport.height} ${screen.name}: ${overflows.length} possible overflow item(s)`);
          for (const item of overflows.slice(0, 8)) {
            console.log(`- <${item.tag}> +${item.delta}px "${item.text}"`);
          }
        }
      }
    }

    cdp.close();
    if (runtimeErrors.length) throw new Error(runtimeErrors.join("\n"));
    if (total === 0) {
      console.log("No horizontal text/control overflow detected at 960x600, 1280x800, or 1440x900 (empty and loaded fixtures).");
    } else {
      process.exitCode = 1;
    }
  }
} finally {
  await stopChild(chrome);
  await stopChild(vite);
  if (profileDir) {
    await removeProfileDir(profileDir);
  }
}
