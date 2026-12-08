// FOR CLAUDE (AI assistant) — not part of the site. See README.md here.
// usage: node --experimental-websocket shot.mjs <baseUrl> <outDir>
//   screenshots pages × viewports (run inside the shot:chromium image; snap.sh does this)
//   and prints every console message and CSP violation per page.
import { writeFileSync, mkdirSync } from "node:fs";
import { launch } from "./cdp.mjs";
const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ONLY = process.env.ONLY;
// A recipe that exists today; SNAP_RECIPE=<slug> if it is ever renamed
const recipe = process.env.SNAP_RECIPE || "tom-kha";
const pagesAll = {
  home: "/",
  recipe: `/recipes/${recipe}/`,
  // ?_cb= already set: otherwise the page reloads itself with one (cache workaround)
  edit: `/recipes/${recipe}/edit/?_cb=1`,
  new: "/recipes/new/",
  login: "/login/",
  notfound: "/no-existe/",
};
const pages = ONLY ? { [ONLY]: pagesAll[ONLY] } : pagesAll;
// Pages whose content comes from the live API (slow: often 5-10 s per request):
// wait until this expression is true (at most API_WAIT_MS) before the shot
const API_WAIT_MS = 25000;
const readyWhen = {
  edit: `!document.body.innerText.includes("Loading options")`,
  new: `!document.body.innerText.includes("Loading options")`,
};
const viewports = { desktop: [1280, 900, false], mobile: [390, 844, true] };
// Time limits (cdp.mjs): about 15 s per screenshot for the whole run, unless CDP_DEADLINE says otherwise
const shots = Object.keys(pages).length * Object.keys(viewports).length;
const { send, on, ev, go: load, sleep, close } = await launch({
  args: ["--ignore-certificate-errors", "--hide-scrollbars"],
  deadlineSec: Number(process.env.CDP_DEADLINE) || 30 + 15 * shots + 25 * 4,
});
if (process.env.DEBUG) console.error("ws open");

// Console messages, uncaught errors and CSP violations, reported per page
let messages = [];
const record = (text) => messages.push(text.slice(0, 300));
on("Runtime.consoleAPICalled", (p) => record(`console.${p.type}: ${p.args.map((a) => a.value ?? a.description ?? "").join(" ")}`));
on("Runtime.exceptionThrown", (p) => record(`uncaught: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`));
// CSP violations and failed loads arrive as Log entries
on("Log.entryAdded", (p) => ["error", "warning"].includes(p.entry.level) && record(`${p.entry.source}: ${p.entry.text}`));
await send("Runtime.enable");
await send("Log.enable");

const go = (url) => load(url, { settleMs: 800 });
const FREEZE = `const s=document.createElement('style');s.textContent='*,*::before,*::after{animation-play-state:paused!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important}';document.head.appendChild(s);document.querySelectorAll('img[loading=lazy]').forEach(i=>i.loading='eager');`;
const report = [];
for (const [pname, path] of Object.entries(pages))
  for (const [vname, [w, h, mobile]] of Object.entries(viewports)) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
    messages = [];
    await go(base + path);
    if (readyWhen[pname]) {
      const until = Date.now() + API_WAIT_MS;
      while (Date.now() < until && !(await ev(readyWhen[pname]))) await sleep(500);
      if (!(await ev(readyWhen[pname]))) record(`still waiting for the API after ${API_WAIT_MS / 1000}s`);
    }
    // Scroll to the bottom and back: loads lazy content (and more home-page cards)
    await send("Runtime.evaluate", { expression: FREEZE + "window.scrollTo(0,document.body.scrollHeight)", awaitPromise: false });
    await sleep(1500);
    await send("Runtime.evaluate", { expression: "window.scrollTo(0,0)" });
    await sleep(300);
    const { result } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true }, { timeoutMs: 30000 });
    writeFileSync(`${out}/${pname}-${vname}.png`, Buffer.from(result.data, "base64"));
    if (messages.length) report.push(`${pname}-${vname}:\n  ${messages.join("\n  ")}`);
    process.stdout.write(".");
  }
console.log(" done");
console.log(report.length ? `Console messages:\n${report.join("\n")}` : "No console messages, errors or CSP violations.");
close(0);
