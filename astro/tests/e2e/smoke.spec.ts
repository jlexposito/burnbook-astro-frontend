import {
  expect,
  fakeLogin,
  firstRecipe,
  simulateApi,
  test,
  visit,
} from "./fixtures";

test("home page lists recipes and searches them", async ({ page }) => {
  await visit(page, "/");
  const cards = page.locator('a[href^="/recipes/"]');
  await expect(cards.first()).toBeVisible();
  const before = await cards.count();
  await page.getByPlaceholder("Nombre o ingrediente…").fill("zzzzzz");
  await expect(cards).toHaveCount(0);
  await page.getByPlaceholder("Nombre o ingrediente…").fill("");
  await expect(cards).toHaveCount(before);
});

test("week menu: generate it, pin a meal and add it to the plan", async ({
  page,
}) => {
  await visit(page, "/semana");
  await page.getByRole("button", { name: "Generar menú" }).click();
  const meals = page.locator('ol a[href^="/recipes/"]');
  await expect(meals).toHaveCount(14);

  // A pinned meal stays when the menu is generated again
  await page.getByRole("button", { name: "Fijar (lunes, comida)" }).click();
  const pinned = (await meals.first().textContent())!.split("·")[0].trim();
  await page.getByRole("button", { name: "Generar de nuevo" }).click();
  await expect(meals.first()).toContainText(pinned);

  // A meal taken out isn't planned
  await page.getByRole("button", { name: "Quitar (domingo, cena)" }).click();
  await expect(meals).toHaveCount(13);

  await page.getByRole("button", { name: "Añadir al plan" }).click();
  await expect(page).toHaveURL(/\/plan\/?$/);
  await expect(page.getByText("Menú añadido al plan")).toBeVisible();
  await expect(page.getByRole("heading", { name: pinned })).toBeVisible();
});

test("week menu: dragging a meal onto another swaps them", async ({ page }) => {
  await visit(page, "/semana");
  await page.getByRole("button", { name: "Generar menú" }).click();
  const title = (slot: number) =>
    page.locator(`[data-slot="${slot}"] a`).first().getAttribute("href");
  const [lunes, martes] = [await title(0), await title(2)];

  // Lunes, comida dragged onto martes, comida, by its handle
  const handle = page.getByRole("button", { name: "Mover (lunes, comida)" });
  const target = page.locator('[data-slot="2"]');
  await handle.hover();
  await page.mouse.down();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, {
    steps: 8,
  });
  await page.mouse.up();

  // Shown swapped, not the same recipe twice
  await expect(page.locator('[data-slot="0"] a').first()).toHaveAttribute(
    "href",
    martes!,
  );
  await expect(page.locator('[data-slot="2"] a').first()).toHaveAttribute(
    "href",
    lunes!,
  );
});

test("recipe page: servings scaler and toolbar", async ({ page }) => {
  const slug = await firstRecipe(page);
  await visit(page, `/recipes/${slug}/`);
  await expect(page.locator("h1")).toBeVisible();
  for (const name of ["Inicio", "Editar", "Al plan", "Imprimir"])
    await expect(page.getByText(name, { exact: true })).toBeVisible();

  const servings = page.locator("[data-servings-value]");
  const start = Number(await servings.textContent());
  await page.getByRole("button", { name: "Más raciones" }).click();
  await expect(servings).toHaveText(String(start + 1));
  await expect(page.locator("[data-servings-note]")).toBeVisible();
});

test("planner: from the home page to the shopping list", async ({ page }) => {
  await visit(page, "/");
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

  // Copy shows a toast (or an error one where the browser refuses)
  await page.getByRole("button", { name: "Copiar" }).click();
  await expect(
    page.getByText(/Lista copiada|No se ha podido copiar/),
  ).toBeVisible();

  // A ticked line moves to "Ya lo tienes" at the end, and back when unticked
  const items = page.locator('input[type="checkbox"]');
  const count = await items.count();
  const firstId = await items.first().getAttribute("id");
  // By id: once ticked, the line is no longer the first one
  await page.locator(`#${firstId}`).check();
  await expect(page.getByText("Ya lo tienes (1)")).toBeVisible();
  await expect(items.last()).toHaveAttribute("id", firstId!);
  await expect(page.locator(`#${firstId}`)).toBeFocused();
  await page.getByRole("button", { name: "Desmarcar todo" }).click();
  await expect(page.getByText("Ya lo tienes")).toHaveCount(0);
  await expect(items).toHaveCount(count);
});

test("recipe page: Al plan adds it with the servings shown", async ({
  page,
}) => {
  const slug = await firstRecipe(page);
  await visit(page, `/recipes/${slug}/`);
  const button = page.locator("[data-plan-button]");
  await page.getByRole("button", { name: "Más raciones" }).click();
  const servings = Number(
    await page.locator("[data-servings-value]").textContent(),
  );
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  const plan = await page.evaluate(() => localStorage.getItem("plan"));
  expect(JSON.parse(plan!)).toEqual({ [slug]: servings });
  await expect(
    page.getByText(`Añadida al plan (${servings} raciones).`),
  ).toBeVisible();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("Quitada del plan.")).toBeVisible();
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

  await visit(page, `/recipes/${slug}/edit/`);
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
  await fakeLogin(page);
  const sent = await simulateApi(page, ({ method, path }) =>
    method === "POST" && path === "/ingredients/parse/"
      ? {
          body: {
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
          },
        }
      : undefined,
  );

  await visit(page, "/recipes/new/");
  await page.getByRole("button", { name: "Añadir a mano" }).click();
  await page.getByText("Pegar ingredientes").click();
  await page
    .getByLabel(/Pega la lista de ingredientes/)
    .fill("2 dientes de ajo picados\nperejil (opcional)");
  await page.getByRole("button", { name: "Rellenar" }).click();
  await expect(page.getByText("Añadidos 2 ingredientes.")).toBeVisible();

  expect(JSON.parse(sent[0].body)).toEqual({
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

test.describe("new recipe from a link (with a simulated API)", () => {
  const TASK = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const LINK = "https://example.com/crema";

  test("an imported recipe fills the form to review", async ({ page }) => {
    await fakeLogin(page);
    const sent = await simulateApi(page, ({ method, path }) => {
      if (method === "POST" && path === "/recipes/import/")
        return { status: 202, body: { task: TASK } };
      if (method === "GET" && path === `/recipes/import/${TASK}/`)
        return {
          body: {
            status: "done",
            recipe: {
              title: "Crema de calabaza",
              instructions: "1. Asa la calabaza.",
              cooking_time: 45,
              servings: 4,
              status: "Draft",
              tags: ["sopa"],
              references: [LINK],
              ingredients: [
                {
                  ingredient: { name: "calabaza", prefix: "asada" },
                  quantity: "1",
                  unit: "kg",
                  optional: false,
                },
              ],
            },
          },
        };
    });

    await visit(page, "/recipes/new/");
    await page.getByLabel("Enlace de la receta").fill(LINK);
    await page.getByRole("button", { name: "Importar" }).click();
    await expect(page.getByText("Importando la receta…")).toBeVisible();
    await expect(page.getByText("Receta importada.")).toBeVisible();
    expect(JSON.parse(sent[0].body)).toEqual({ url: LINK, save: false });
    await page.getByRole("button", { name: "Cerrar aviso" }).click();
    await expect(page.getByText("Receta importada.")).toHaveCount(0);

    const form = page.locator("form");
    await expect(form.locator('input[name="title"]')).toHaveValue(
      "Crema de calabaza",
    );
    await expect(form.locator('textarea[name="instructions"]')).toHaveValue(
      "1. Asa la calabaza.",
    );
    await expect(form.locator('input[name="ingredient_name[]"]')).toHaveValue(
      "calabaza",
    );
    await expect(
      form.locator('input[name="references[]"]').first(),
    ).toHaveValue(LINK);

    // Nothing is saved until Guardar
    expect(sent).toHaveLength(1);
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Receta guardada.")).toBeVisible();
    expect(sent[1].path).toBe("/recipes/");
    expect(sent[1].body).toContain("Crema de calabaza");
  });

  test("save without review", async ({ page }) => {
    await fakeLogin(page);
    const sent = await simulateApi(page, ({ method, path }) => {
      if (method === "POST" && path === "/recipes/import/")
        return { status: 202, body: { task: TASK } };
      if (method === "GET" && path === `/recipes/import/${TASK}/`)
        return { body: { status: "saved", title: "Crema de calabaza" } };
    });

    await visit(page, "/recipes/new/");
    await page.getByLabel("Enlace de la receta").fill(LINK);
    await page.getByLabel("Guardar sin revisar").check();
    await page.getByRole("button", { name: "Importar" }).click();
    await expect(
      page.getByText("Receta «Crema de calabaza» guardada como borrador."),
    ).toBeVisible();
    expect(JSON.parse(sent[0].body)).toEqual({ url: LINK, save: true });
  });

  test("a failed import falls back to the empty form", async ({ page }) => {
    await fakeLogin(page);
    await simulateApi(page, ({ method, path }) => {
      if (method === "POST" && path === "/recipes/import/")
        return { status: 202, body: { task: TASK } };
      if (method === "GET" && path === `/recipes/import/${TASK}/`)
        return { body: { status: "failed", reason: "extract" } };
    });

    await visit(page, "/recipes/new/");
    await page.getByLabel("Enlace de la receta").fill(LINK);
    await page.getByRole("button", { name: "Importar" }).click();
    await expect(
      page.getByText("No se ha encontrado una receta en ese enlace."),
    ).toBeVisible();
    await expect(page.locator('input[name="title"]')).toHaveValue("");
  });

  test("a link that already has a recipe stays on step 1", async ({ page }) => {
    await fakeLogin(page);
    await simulateApi(page, ({ method, path }) =>
      method === "POST" && path === "/recipes/import/"
        ? { status: 409, body: { title: "Crema de calabaza" } }
        : undefined,
    );

    await visit(page, "/recipes/new/");
    await page.getByLabel("Enlace de la receta").fill(LINK);
    await page.getByRole("button", { name: "Importar" }).click();
    await expect(
      page.getByText(
        "Ya existe una receta con este enlace: «Crema de calabaza».",
      ),
    ).toBeVisible();
    await expect(page.getByLabel("Enlace de la receta")).toBeEnabled();
  });
});

test("editing asks for a login and comes back", async ({ page }) => {
  await visit(page, "/recipes/new/");
  await expect(page).toHaveURL(/\/login\/?\?next=%2Frecipes%2Fnew/);
  // Never logged in: no "session expired" toast
  await expect(page.getByText("Tu sesión ha caducado")).toHaveCount(0);

  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const token = `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`;
  await simulateApi(page, ({ path }) =>
    path === "/token/"
      ? { body: { access: token, refresh: token } }
      : undefined,
  );
  await page.locator('input[name="username"]').fill("cheff");
  await page.locator('input[name="password"]').fill("secreto");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/recipes\/new\/?$/);
  await expect(page.getByText("Sesión iniciada.")).toBeVisible();
});

test("an expired login says so on the login page", async ({ page }) => {
  await visit(page, "/");
  // A login whose tokens expired and can't be renewed
  const payload = Buffer.from(JSON.stringify({ exp: 1 })).toString("base64url");
  const token = `eyJhbGciOiJIUzI1NiJ9.${payload}.sig`;
  await page.evaluate(
    (t) => localStorage.setItem("tokens", JSON.stringify(t)),
    { access: token, refresh: token },
  );
  await simulateApi(page, ({ path }) =>
    path === "/token/refresh/" ? { status: 401, body: {} } : undefined,
  );
  await visit(page, "/recipes/new/");
  await expect(page).toHaveURL(/\/login\/?\?next=/);
  await expect(page.getByText("Tu sesión ha caducado.")).toBeVisible();
});

test.describe("offline", () => {
  test.use({ serviceWorkers: "allow" });

  test("visited recipes and the planner open without a connection", async ({
    page,
    context,
  }) => {
    const slug = await firstRecipe(page);
    await visit(page, `/recipes/${slug}/`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // Once the worker controls the page, this visit is cached
    await page.reload();
    const title = await page.locator("h1").textContent();

    await context.setOffline(true);
    await visit(page, `/recipes/${slug}/`);
    await expect(page.locator("h1")).toHaveText(title!);
    await visit(page, "/plan/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
});
