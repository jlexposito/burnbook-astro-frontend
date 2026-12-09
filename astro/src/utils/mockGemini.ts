// Dev only: fake answers for the Gemini features (and for saving the
// recipe), so the import and paste screens can be tried end to end without
// calling the API, spending Gemini quota or creating a recipe.
// Open /recipes/new/?mock on the dev server (./dev.sh); ?mock=saved,
// ?mock=failed or ?mock=exists show the other outcomes. Production builds
// never use it (import.meta.env.DEV is false there).
import type { RecipeImportResult } from "@utils/api";

const IMPORT_MS = 5000; // long enough to see the spinner and a phrase or two
const PASTE_MS = 1500;

/** The ?mock outcome on the dev server, or null to call the real API. */
export function geminiMock(): string | null {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("mock");
  return value === null ? null : value || "done";
}

const wait = (ms: number) =>
  new Promise((resolve) => window.setTimeout(resolve, ms));

let importReadyAt = 0;
let importResult: RecipeImportResult = { status: "pending" };

export async function mockStartRecipeImport(
  mode: string,
  url: string,
  save: boolean,
): Promise<{ status: number; data: unknown }> {
  await wait(300);
  if (mode === "exists")
    return { status: 409, data: { title: "Crema de calabaza asada" } };
  importReadyAt = Date.now() + IMPORT_MS;
  importResult =
    mode === "failed"
      ? { status: "failed", reason: "extract" }
      : save
        ? { status: "saved", title: "Crema de calabaza asada" }
        : {
            status: "done",
            recipe: {
              title: "Crema de calabaza asada",
              instructions:
                "1. Asa la calabaza y la zanahoria 40 minutos a 200 °C.\n2. Sofríe la cebolla y el ajo.\n3. Tritura todo con el caldo y sirve con nata.",
              cooking_time: 60,
              servings: 4,
              status: "Draft",
              tags: ["sopa", "cena"],
              references: [url],
              ingredients: [
                {
                  ingredient: { name: "calabaza", prefix: "asada" },
                  quantity: "1",
                  unit: "kg",
                  optional: false,
                },
                {
                  ingredient: { name: "ajo", prefix: "dientes de, picados" },
                  quantity: "2",
                  unit: "unit",
                  optional: false,
                },
                {
                  ingredient: { name: "cebolla", prefix: "" },
                  quantity: "1",
                  unit: "unit",
                  optional: false,
                },
                {
                  ingredient: { name: "nata", prefix: "para servir" },
                  quantity: "",
                  unit: "al_gusto",
                  optional: true,
                },
              ],
            },
          };
  return { status: 202, data: { task: "mock" } };
}

export async function mockGetRecipeImport(): Promise<{
  status: number;
  data: unknown;
}> {
  await wait(200);
  const done = Date.now() >= importReadyAt;
  return { status: 200, data: done ? importResult : { status: "pending" } };
}

/** ?mock=failed: Gemini unavailable (503); otherwise three rows. */
export async function mockParseIngredients(mode: string): Promise<{
  status: number;
  data: unknown;
}> {
  await wait(PASTE_MS);
  if (mode === "failed") return { status: 503, data: {} };
  return {
    status: 200,
    data: {
      ingredients: [
        {
          name: "ajo",
          prefix: "dientes de, picados",
          quantity: "2",
          unit: "unit",
          optional: false,
        },
        {
          name: "aceite de oliva",
          prefix: "",
          quantity: "2",
          unit: "tablespoon",
          optional: false,
        },
        {
          name: "perejil",
          prefix: "fresco",
          quantity: "",
          unit: "al_gusto",
          optional: true,
        },
      ],
    },
  };
}

/** Saving with ?mock: nothing is sent; the form's fields go to the console. */
export async function mockSaveRecipe(
  url: string,
  method: string,
  data: FormData,
): Promise<{ status: number; data: unknown }> {
  await wait(1000);
  console.info(
    `[mock] ${method} ${url} (not sent)`,
    [...data.entries()].map(([name, value]) =>
      typeof value === "string" ? [name, value] : [name, value.name],
    ),
  );
  return { status: method === "POST" ? 201 : 204, data: {} };
}
