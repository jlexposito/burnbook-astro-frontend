// FOR CLAUDE (AI assistant) — not part of the site. See README.md here.
// Headless Chromium over the DevTools protocol (CDP), with time limits, so a
// check stops with a clear message instead of hanging:
//   - each command fails after `timeoutMs` (default 15 s) with its name;
//   - go() gives up loading a page after 30 s;
//   - the whole script exits after CDP_DEADLINE seconds (default 180).
// Used by shot.mjs and themetest.mjs; use it for one-off checks too:
//   import { launch } from "./cdp.mjs";
//   const { send, on, ev, go, frame, sleep, close } = await launch();
import { spawn } from "node:child_process";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const withTimeout = (promise, ms, what) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${what}: no answer after ${ms / 1000}s`)), ms).unref()),
  ]);

export async function launch({ args = [], deadlineSec = Number(process.env.CDP_DEADLINE) || 180 } = {}) {
  const chrome = spawn(
    "chromium-browser",
    ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--remote-debugging-port=9222", ...args, "about:blank"],
    { stdio: "ignore" },
  );
  const close = (code = 0) => {
    chrome.kill("SIGKILL");
    process.exit(code);
  };
  // The whole run: never longer than the deadline
  setTimeout(() => {
    console.error(`\nGave up: still running after ${deadlineSec}s (CDP_DEADLINE).`);
    close(2);
  }, deadlineSec * 1000).unref();
  process.on("unhandledRejection", (error) => {
    console.error(`\nStopped: ${error?.message ?? error}`);
    close(1);
  });

  // Connect: Chromium has 10 s to offer a page, the socket 5 s to open
  let ws;
  for (let i = 0; i < 50 && !ws; i++) {
    await sleep(200);
    try {
      const list = await (await fetch("http://127.0.0.1:9222/json/list", { signal: AbortSignal.timeout(2000) })).json();
      const page = list.find((target) => target.type === "page");
      if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
    } catch {}
  }
  if (!ws) {
    console.error("Chromium offered no page to control within 10s");
    close(1);
  }
  await withTimeout(new Promise((resolve) => ws.addEventListener("open", resolve)), 5000, "opening the DevTools socket");

  let id = 0;
  const pending = new Map();
  const waiters = [];
  const listeners = [];
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
    if (message.method) listeners.filter((l) => l.method === message.method).forEach((l) => l.callback(message.params));
    if (message.method)
      waiters
        .filter((waiter) => waiter.method === message.method)
        .forEach((waiter) => {
          waiters.splice(waiters.indexOf(waiter), 1);
          waiter.resolve(message);
        });
  });

  /** A CDP command; fails (stopping the script) if Chromium doesn't answer in time */
  const send = (method, params = {}, { timeoutMs = 15000 } = {}) => {
    const i = ++id;
    return withTimeout(
      new Promise((resolve) => {
        pending.set(i, resolve);
        ws.send(JSON.stringify({ id: i, method, params }));
      }),
      timeoutMs,
      method,
    ).finally(() => pending.delete(i));
  };
  /** Wait for a CDP event */
  const once = (method, { timeoutMs = 15000 } = {}) =>
    withTimeout(new Promise((resolve) => waiters.push({ method, resolve })), timeoutMs, `waiting for ${method}`);
  /** Call `callback(params)` on every `method` event (e.g. "Runtime.consoleAPICalled") */
  const on = (method, callback) => listeners.push({ method, callback });
  /** Evaluate in the page; returns the value */
  const ev = async (expression, options) =>
    (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, options)).result?.result?.value;
  /** Load a URL (location.assign: Page.navigate can hang) and wait until it's complete; false if it took over timeoutMs */
  const go = async (url, { timeoutMs = 30000, settleMs = 0 } = {}) => {
    await ev(`location.assign(${JSON.stringify(url)})`);
    const until = Date.now() + timeoutMs;
    while (Date.now() < until) {
      await sleep(200);
      const state = await ev("document.readyState + '|' + location.href").catch(() => "");
      if (state === "complete|" + url) {
        await sleep(settleMs);
        return true;
      }
    }
    console.error(`timeout loading ${url} (${timeoutMs / 1000}s)`);
    return false;
  };
  /** Headless Chromium draws no frames on its own: force a few (view transitions, animations) */
  const frame = async (count = 2) => {
    for (let i = 0; i < count; i++) {
      await send("Page.captureScreenshot", { format: "jpeg", quality: 10 });
      await sleep(100);
    }
  };

  await send("Page.enable");
  return { send, on, once, ev, go, frame, sleep, close };
}
