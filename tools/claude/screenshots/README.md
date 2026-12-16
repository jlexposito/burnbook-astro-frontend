# Screenshot tooling — for Claude

**This folder is for Claude (the AI coding assistant), not for the website.** Nothing here
is built or deployed, and the site does not depend on it. People can run it too, but it
exists so Claude can check its own changes in a real browser.

It was brought over from another Astro project and adapted to Burnbook (December 2026):
static build, `astro/` instead of `frontend/`, no themes. Every part was run here and works.

## What it does

- `snap.sh <name> [outRoot]`: production-builds the current `astro/` code (same `node:22-alpine`
  image, pnpm store and corepack volumes as `dev.sh`), serves it like Cloudflare Pages on
  `127.0.0.1:8297` and takes full-page screenshots of 9 pages × 2 viewports (18 PNGs) into
  `<outRoot>/shots-<name>`. It also **lists every console message, uncaught error and CSP
  violation** per page, or says there were none.
  - Pages: `home`, `recipe` (`/recipes/tom-kha/`), `edit` (its edit page), `new`, `login`, `notfound`,
    and the planner: `plan` (`/plan/`) and `list` (`/plan/#lista`, the shopping list). Before
    those two it fills a sample plan in `localStorage` (the first 4 recipes in
    `/planner-data.json` with 5 or more ingredients, 2 ingredients ticked), so they aren't empty.
    And `week` (`/semana/`, the week menu, before a menu is generated).
    `SNAP_RECIPE=<slug>` picks another recipe if that one is ever renamed.
  - Viewports: desktop 1280×900 and mobile 390×844.
  - `ONLY=<page>` limits it to one page. The CSP in `public/_headers` is enforced, so
    anything it blocks shows up as a violation. (`CSP_ENFORCE=1` only matters for a
    `Content-Security-Policy-Report-Only` header, which this site no longer has.)
  - `outRoot` defaults to `$SNAP_OUT`, else `/tmp/burnbook-snap`. Use the session scratchpad.
  - A full run takes about 1 minute on jexpositoLaptop (the edit/new pages wait for the API).
- `compare.sh <before> <after> [diffDir]`: compares two screenshot sets. For each pair it prints
  the number of changed pixels and the box around the change (`WxH+X+Y`), and writes highlighted
  diff images. Identical code gives `same` for every shot.
- `serve.mjs <dist> <port>`: the static server `snap.sh` uses. Serves `/path/` as
  `path/index.html`, `404.html` (status 404) for anything missing, and the `/*` headers of
  `dist/_headers`.
- `shot.mjs`: the screenshot script `snap.sh` runs. Pages and viewports are at the top.
- `cdp.mjs`: headless-Chromium helpers (`launch()` gives `send`, `on`, `once`, `ev`, `go`,
  `frame`, `sleep`, `close`). **Use it for one-off browser checks too** (it has the time limits
  below): `on("Runtime.consoleAPICalled", cb)` and friends to collect events.
- `Containerfile`: the `shot:chromium` image (Alpine 3.20: Chromium 131, Node 20, ImageMagick 7).
  `snap.sh` builds it the first time it runs. It is shared with the other project on this machine.

## Typical use

```sh
T=tools/claude/screenshots; OUT=<scratchpad>
$T/snap.sh before $OUT        # before editing (or from a stash of the old code)
# … make the change …
$T/snap.sh after $OUT
$T/compare.sh $OUT/shots-before $OUT/shots-after
```

Then read the diff images and the screenshots whose numbers changed, and say which changes
were intended.

For a one-off check (an interaction, a computed style), serve a build and use `cdp.mjs` from
the same image:

```sh
podman run --rm --init --network host -v "$PWD/tools/claude/screenshots:/t:ro" -v "$SCRIPT_DIR:/s:ro" \
  shot:chromium node --experimental-websocket /s/check.mjs   # check.mjs: import { launch } from "/t/cdp.mjs"
```

## When to use it (and when not)

- **Changes that can shift the look of several pages** (global CSS, Tailwind `@theme`, layouts,
  shared components): full run before and after, then `compare.sh`.
- **One page or component:** `ONLY=<page>` (2 shots).
- **Changes with no visual effect** (logic, config): `pnpm check` and `pnpm build` are enough;
  a single `ONLY=` run is still a cheap way to catch console errors and hydration problems.
- **Small, local edits** (copy, one class): no screenshots.

## Time limits

A stuck step ends the run with a message saying what was stuck, instead of hanging it:

- `cdp.mjs`: each browser command fails after 15 s (`send(method, params, { timeoutMs })` to
  change it), a page load gives up after 30 s, and the whole script exits after `CDP_DEADLINE`
  seconds. It closes Chromium on the way out.
- `snap.sh`: the build and the screenshot container are limited to `SNAP_BUILD_TIMEOUT` and
  `SNAP_SHOT_TIMEOUT` (600 s each). Its containers run with `--init`, so they can be stopped
  (as PID 1, node ignores SIGTERM). It only ever stops its own containers
  (`snap-build`, `snap-srv`, `snap-shot`).
- Run one-off containers the same way (`timeout -k 10 <s> podman run --rm --init --name <n> …`).

## Learned in this project

- **The build output must be mounted inside `/code`** (`astro/.tmp-snap`, gitignored, removed
  afterwards). Astro moves files from `.astro/` into the output folder with `rename()`, which
  fails with `EXDEV: cross-device link not permitted` when the output is a separate volume.
- **The recipe API is slow** (5–10 s per request, measured December 2026). The edit and new pages
  load ingredients, units and tags from it, so `shot.mjs` waits (up to 25 s) until "Loading
  options" is gone. Without that, the screenshot shows the form half-loaded.
- **`go()` waits for the exact URL**: a page that redirects or rewrites its own URL (as the
  edit page did with `?_cb=` until December 2026) makes it time out after 30 s.
- **Emoji show as boxes** (the "Ingredientes"/"Referencias" headings in the form): the Alpine
  image has no emoji font. It is the screenshot image, not the site.
- The 404 page logs one `Failed to load resource … 404`: that is the page itself, expected.
- `compare.sh` used to report every box at `+0+0` (it trimmed before measuring); fixed here, so
  the copy in the other project still has that bug.
- Chromium from the **host** (flatpak `com.google.Chrome --headless=new --enable-logging=stderr
  --dump-dom`) also works for quick checks: console messages and CSP violations appear in stderr
  as `INFO:CONSOLE`. Calling `/app/extra/chrome` directly fails (SUID sandbox); use `flatpak run`.

## Learned in the other project (still true)

- **Use a production build, not the dev server.** The dev server loads hundreds of modules and
  headless Chromium runs out of resources (`ERR_INSUFFICIENT_RESOURCES`).
- Chromium needs `--disable-dev-shm-usage` (small `/dev/shm` in containers) and runs with
  `--network host`. Node 20 needs `--experimental-websocket`.
- `Page.navigate` can hang. The scripts navigate with `location.assign` and poll `document.readyState`.
- **Testing interactions (drag, tap, hover) with `Input.dispatch*Event`:**
  - Touch: `Emulation.setTouchEmulationEnabled` plus a mobile viewport; `(pointer: coarse)` then matches.
  - Check the target first with `document.elementFromPoint(x, y)`, and aim well inside the element.
  - A tap that lands on a link opens it, and every later step then waits on a page that's gone:
    check `location` after taps.
  - **Hover: send `mouseMoved` with `button: "none"`.** With `button: "left"` it counts as a drag
    and `:hover` doesn't change.
  - Hover needs `--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4`
    in `launch({ args })`, or `(hover: hover)` rules never apply.
  - Smooth scrolling is still moving after `scrollIntoView`: set
    `document.documentElement.style.scrollBehavior = "auto"` first.
  - **Scroll-driven code (IntersectionObserver, `requestAnimationFrame`) only runs when a frame is
    drawn.** After scrolling, call `frame()` (and wait a moment) before reading the result.
    The home page's infinite scroll uses `requestAnimationFrame`.
  - `Page.captureScreenshot` with a `clip`: `x`/`y` count from the top of the page, not the window.
  - **To see a moment of an animation**, pause it and set its time:
    `document.getAnimations().forEach(a => { a.pause(); a.currentTime = 300 })`, then `frame()`.
- Animations are frozen and lazy images forced to eager before each shot. The freeze is a
  constructed stylesheet (`adoptedStyleSheets`): until December 2026 it was a `<style>` added
  at runtime, which the site's CSP blocks, so nothing was frozen and every page reported a
  CSP violation that came from the tool.
