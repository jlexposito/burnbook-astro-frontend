import { test as base, expect } from "@playwright/test";

// A transparent 1×1 GIF
const PIXEL = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

// Every test fails on an uncaught exception or a CSP violation (an inline
// script or style without its hash, an origin missing from the policy…).
export const test = base.extend<{
  pageProblems: string[];
  localImages: void;
}>({
  // Recipe photos come from the image CDN: answered here with a tiny image,
  // so no page waits on the network for its load event (slow on a busy
  // machine, and an outside service the tests shouldn't depend on)
  localImages: [
    async ({ page }, use) => {
      await page.route("https://burnbookcdn.fauno.nl/**", (route) =>
        route.fulfill({ contentType: "image/gif", body: PIXEL }),
      );
      await use();
    },
    { auto: true },
  ],
  pageProblems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(`error: ${error.message}`));
      await page.exposeFunction("__reportCsp", (text: string) =>
        problems.push(`CSP: ${text}`),
      );
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (event) => {
          const report = (window as unknown as Record<string, unknown>)
            .__reportCsp as (text: string) => void;
          report(
            `${event.violatedDirective} ${event.blockedURI} ${event.sample}`,
          );
        });
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Opens a page and waits until its client:load islands have hydrated (Astro
 * removes their `ssr` attribute then): before that, a click or typing on the
 * server-rendered HTML does nothing, which a busy machine makes likely.
 */
export async function visit(
  page: import("@playwright/test").Page,
  path: string,
) {
  await page.goto(path);
  await expect(page.locator('astro-island[client="load"][ssr]')).toHaveCount(0);
}

/** The slug of the first recipe on the home page. */
export async function firstRecipe(page: import("@playwright/test").Page) {
  await visit(page, "/");
  const href = await page
    .locator('a[href^="/recipes/"]')
    .first()
    .getAttribute("href");
  return href!.replace(/^\/recipes\/|\/$/g, "");
}

/** Stores a login that hasn't expired (the pages only check the expiry). */
export async function fakeLogin(page: import("@playwright/test").Page) {
  await visit(page, "/");
  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const token = `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`;
  await page.evaluate(
    (t) => localStorage.setItem("tokens", JSON.stringify(t)),
    { access: token, refresh: token },
  );
}

type SimulatedRequest = { method: string; path: string; body: string };

// The form's option lists, so form tests don't depend on what the real API
// returned when the site was built (it may have been restarting)
const UNITS = [
  "kg",
  "gr",
  "l",
  "ml",
  "tablespoon",
  "teaspoon",
  "cup",
  "unit",
  "al_gusto",
].map((name) => ({ name }));
const INGREDIENTS = ["ajo", "perejil", "cebolla", "aceite de oliva"].map(
  (name) => ({ name, prefix: "" }),
);
const OPTION_LISTS: Record<string, unknown> = {
  "/units/": UNITS,
  "/ingredients/": INGREDIENTS,
};

/**
 * Answers the API's requests with answer(request) (JSON), or else the form's
 * option lists or {} with 200; returns the POST and PUT requests it received.
 */
export async function simulateApi(
  page: import("@playwright/test").Page,
  answer: (
    request: SimulatedRequest,
  ) => { status?: number; body: unknown } | undefined = () => undefined,
) {
  const sent: SimulatedRequest[] = [];
  await page.route("**/form-options.json", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({ units: UNITS, ingredients: INGREDIENTS }),
    }),
  );
  await page.route("https://burnbookapi.fauno.nl/**", async (route) => {
    const request = route.request();
    const simulated = {
      method: request.method(),
      path: new URL(request.url()).pathname,
      body: request.postData() ?? "",
    };
    if (simulated.method === "POST" || simulated.method === "PUT")
      sent.push(simulated);
    const reply =
      simulated.method === "OPTIONS"
        ? undefined
        : (answer(simulated) ??
          (simulated.method === "GET" && simulated.path in OPTION_LISTS
            ? { body: OPTION_LISTS[simulated.path] }
            : undefined));
    await route.fulfill({
      status: simulated.method === "OPTIONS" ? 204 : (reply?.status ?? 200),
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(reply?.body ?? {}),
    });
  });
  return sent;
}
