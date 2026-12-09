import { expect, firstRecipe, test } from "./fixtures";

test("home page lists recipes and searches them", async ({ page }) => {
  await page.goto("/");
  const cards = page.locator('a[href^="/recipes/"]');
  await expect(cards.first()).toBeVisible();
  const before = await cards.count();
  await page.getByPlaceholder("Nombre o ingrediente…").fill("zzzzzz");
  await expect(cards).toHaveCount(0);
  await page.getByPlaceholder("Nombre o ingrediente…").fill("");
  await expect(cards).toHaveCount(before);
});

test("recipe page: servings scaler and toolbar", async ({ page }) => {
  const slug = await firstRecipe(page);
  await page.goto(`/recipes/${slug}/`);
  await expect(page.locator("h1")).toBeVisible();
  for (const name of ["Editar", "Al plan", "Imprimir"])
    await expect(page.getByText(name, { exact: true })).toBeVisible();

  const servings = page.locator("[data-servings-value]");
  const start = Number(await servings.textContent());
  await page.getByRole("button", { name: "Más raciones" }).click();
  await expect(servings).toHaveText(String(start + 1));
  await expect(page.locator("[data-servings-note]")).toBeVisible();
});

test("planner: from the home page to the shopping list", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Planificar" }).click();
  const card = page.locator('a[href^="/recipes/"]').first();
  const title = (await card.locator("h2, h3").first().textContent())!.trim();
  await card.click();
  // In planner mode a click adds the recipe instead of opening it
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("status")).toHaveText("1 receta en el plan");

  await page.getByRole("link", { name: "Ver plan" }).click();
  await expect(page).toHaveURL(/\/plan\/?$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.getByRole("button", { name: /Confirmar/ }).click();
  await expect(page).toHaveURL(/#lista$/);
  await expect(page.locator('input[type="checkbox"]').first()).toBeVisible();
});

test("recipe page: Al plan adds it with the servings shown", async ({
  page,
}) => {
  const slug = await firstRecipe(page);
  await page.goto(`/recipes/${slug}/`);
  const button = page.locator("[data-plan-button]");
  await page.getByRole("button", { name: "Más raciones" }).click();
  const servings = Number(
    await page.locator("[data-servings-value]").textContent(),
  );
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  const plan = await page.evaluate(() => localStorage.getItem("plan"));
  expect(JSON.parse(plan!)).toEqual({ [slug]: servings });
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("editing asks for a login and comes back", async ({ page }) => {
  await page.goto("/recipes/new/");
  await expect(page).toHaveURL(/\/login\/?\?next=%2Frecipes%2Fnew/);
});

test.describe("offline", () => {
  test.use({ serviceWorkers: "allow" });

  test("visited recipes and the planner open without a connection", async ({
    page,
    context,
  }) => {
    const slug = await firstRecipe(page);
    await page.goto(`/recipes/${slug}/`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Once the worker controls the page, this visit is cached
    await page.reload();
    const title = await page.locator("h1").textContent();

    await context.setOffline(true);
    await page.goto(`/recipes/${slug}/`);
    await expect(page.locator("h1")).toHaveText(title!);
    await page.goto("/plan/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
