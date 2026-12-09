import { test as base, expect } from "@playwright/test";

// Every test fails on an uncaught exception or a CSP violation (an inline
// script or style without its hash, an origin missing from the policy…).
export const test = base.extend<{ pageProblems: string[] }>({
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

/** The slug of the first recipe on the home page. */
export async function firstRecipe(page: import("@playwright/test").Page) {
  await page.goto("/");
  const href = await page
    .locator('a[href^="/recipes/"]')
    .first()
    .getAttribute("href");
  return href!.replace(/^\/recipes\/|\/$/g, "");
}
