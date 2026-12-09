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

test("editing saves the recipe as multipart (with a simulated API)", async ({
  page,
}) => {
  const slug = await firstRecipe(page);
  // A login that hasn't expired (the page only checks the expiry)
  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const token = `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`;
  await page.evaluate(
    (t) => localStorage.setItem("tokens", JSON.stringify(t)),
    { access: token, refresh: token },
  );

  const sent: { method: string; contentType: string; body: string }[] = [];
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "*",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  };
  await page.route("https://burnbookapi.fauno.nl/**", async (route) => {
    const request = route.request();
    if (request.method() === "PUT" || request.method() === "POST")
      sent.push({
        method: request.method(),
        contentType: (await request.headerValue("content-type")) ?? "",
        body: request.postData() ?? "",
      });
    await route.fulfill({
      status: request.method() === "OPTIONS" ? 204 : 200,
      headers: { ...cors, "Content-Type": "application/json" },
      body: "{}",
    });
  });

  await page.goto(`/recipes/${slug}/edit/`);
  const title = page.locator('input[name="title"]');
  await expect(title).not.toHaveValue("");
  await title.fill(`${await title.inputValue()} editado`);
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByText("Receta guardada.")).toBeVisible();

  // axios must send the FormData as is (with the image), not as JSON
  expect(sent).toHaveLength(1);
  expect(sent[0].method).toBe("PUT");
  expect(sent[0].contentType).toMatch(/^multipart\/form-data; boundary=/);
  expect(sent[0].body).toContain(" editado");
  expect(sent[0].body).toContain('name="ingredient_optional[]"');
});

test("pasted ingredients fill the rows (with a simulated API)", async ({
  page,
}) => {
  await firstRecipe(page);
  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const token = `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`;
  await page.evaluate(
    (t) => localStorage.setItem("tokens", JSON.stringify(t)),
    { access: token, refresh: token },
  );

  const parsed: string[] = [];
  await page.route("https://burnbookapi.fauno.nl/**", async (route) => {
    const request = route.request();
    const isParse =
      request.method() === "POST" &&
      request.url().endsWith("/ingredients/parse/");
    if (isParse) parsed.push(request.postData() ?? "");
    await route.fulfill({
      status: request.method() === "OPTIONS" ? 204 : 200,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
        "Content-Type": "application/json",
      },
      body: isParse
        ? JSON.stringify({
            ingredients: [
              {
                name: "ajo",
                prefix: "dientes de, picados",
                quantity: "2",
                unit: "unit",
                optional: false,
              },
              {
                name: "perejil",
                prefix: "",
                quantity: "",
                unit: "al_gusto",
                optional: true,
              },
            ],
          })
        : "{}",
    });
  });

  await page.goto("/recipes/new/");
  await page.getByText("Pegar ingredientes").click();
  await page
    .getByLabel(/Pega la lista de ingredientes/)
    .fill("2 dientes de ajo picados\nperejil (opcional)");
  await page.getByRole("button", { name: "Rellenar" }).click();
  await expect(page.getByText("Añadidos 2 ingredientes.")).toBeVisible();

  expect(JSON.parse(parsed[0])).toEqual({
    text: "2 dientes de ajo picados\nperejil (opcional)",
  });
  // The empty starting row is replaced by the pasted ones
  const form = page.locator("form");
  await expect(form.locator('input[name="ingredient_name[]"]')).toHaveCount(2);
  const values = (name: string) =>
    form
      .locator(`input[name="${name}"]`)
      .evaluateAll((inputs) =>
        inputs.map((input) => (input as HTMLInputElement).value),
      );
  expect(await values("ingredient_name[]")).toEqual(["ajo", "perejil"]);
  expect(await values("ingredient_prefix[]")).toEqual([
    "dientes de, picados",
    "",
  ]);
  expect(await values("ingredient_unit[]")).toEqual(["unit", "al_gusto"]);
  expect(await values("ingredient_optional[]")).toEqual(["false", "true"]);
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
