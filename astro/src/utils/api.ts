// types
import {
  type Recipe,
  type Tag,
  type Ingredient,
  type Unit,
  type LoginResult,
  type RecipeIngredient,
} from "@utils/interfaces";

// The axiosClient interceptor resolves failed requests to null
import { axiosClient, axiosClientNoIntercept } from "@utils/apiClient";
import { $tokens } from "@stores/apiStore";
import { isTokenFresh } from "@utils/auth";
import {
  geminiMock,
  mockGetRecipeImport,
  mockParseIngredients,
  mockSaveRecipe,
  mockStartRecipeImport,
} from "@utils/mockGemini";

export function getRecipes(): Promise<Recipe[] | null> {
  return axiosClient.get("/recipes/");
}

export function getRecipe(id: string): Promise<Recipe | null> {
  return axiosClient.get(`/recipes/${id}/`);
}

export function getTags(): Promise<Tag[] | null> {
  return axiosClient.get(`/tags/`);
}

export function getIngredients(): Promise<Ingredient[] | null> {
  return axiosClient.get(`/ingredients/`);
}

export function getUnits(): Promise<Unit[] | null> {
  return axiosClient.get(`/units/`);
}

// The recipe form's option lists. The build writes a snapshot of them to
// FORM_OPTIONS_PATH (pages/form-options.json.ts), served by Cloudflare and
// preloaded by the form pages; a list missing from it comes from the API.
export const FORM_OPTIONS_PATH = "/form-options.json";

type FormOptions = { ingredients: Ingredient[] | null; units: Unit[] | null };
let formOptions: Promise<FormOptions | null> | undefined;

function getFormOptions(): Promise<FormOptions | null> {
  formOptions ??= fetch(FORM_OPTIONS_PATH)
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null);
  return formOptions;
}

export async function getIngredientOptions(): Promise<Ingredient[] | null> {
  return (await getFormOptions())?.ingredients ?? getIngredients();
}

export async function getUnitOptions(): Promise<Unit[] | null> {
  return (await getFormOptions())?.units ?? getUnits();
}

export function doLogin(
  username: string,
  password: string,
): Promise<LoginResult> {
  const loginData = JSON.stringify({
    username: username,
    password: password,
  });
  return axiosClientNoIntercept.post("/token/", loginData);
}

/**
 * Create (POST) or update (PUT) a recipe with the form's data (multipart, it
 * may include the image). Resolves with any HTTP status; rejects only when the
 * server cannot be reached.
 */
export async function saveRecipe(
  url: string,
  method: "POST" | "PUT",
  data: FormData,
  accessToken: string,
): Promise<{ status: number; data: unknown }> {
  const response = await axiosClientNoIntercept.request({
    url,
    method,
    data,
    headers: {
      // Not the client's default JSON: axios would convert the FormData to
      // JSON. In the browser axios then drops this header so the browser can
      // add the multipart boundary itself.
      "Content-Type": "multipart/form-data",
      Authorization: `Bearer ${accessToken}`,
    },
    validateStatus: () => true,
  });
  return { status: response.status, data: response.data };
}

/**
 * New access token from the stored refresh token (POST /token/refresh/).
 * Saves it (and a rotated refresh token, if the API sends one); null when the
 * refresh token is missing, expired or rejected.
 */
export async function refreshAccessToken(): Promise<string | null> {
  const { refresh } = $tokens.get();
  if (!refresh) return null;
  try {
    const response = await axiosClientNoIntercept.post(
      "/token/refresh/",
      JSON.stringify({ refresh }),
      { validateStatus: () => true },
    );
    const access = response.data?.access;
    if (response.status !== 200 || typeof access !== "string") return null;
    $tokens.set({ access, refresh: response.data?.refresh ?? refresh });
    return access;
  } catch {
    return null;
  }
}

/**
 * Runs a request with the stored access token. On a 401 it renews the token
 * once (refreshAccessToken) and retries, so an expired access token does not
 * interrupt editing. Clears the tokens when the session cannot be renewed.
 */
async function withSession(
  send: (accessToken: string) => Promise<{ status: number; data: unknown }>,
): Promise<{ status: number; data: unknown }> {
  let result = await send($tokens.get().access);
  if (result.status !== 401) return result;

  const access = await refreshAccessToken();
  if (access) result = await send(access);
  if (result.status === 401) $tokens.set({ refresh: "", access: "" });
  return result;
}

/** saveRecipe with the stored session (see withSession). */
export function saveRecipeAuthenticated(
  url: string,
  method: "POST" | "PUT",
  data: FormData,
): Promise<{ status: number; data: unknown }> {
  if (import.meta.env.DEV && geminiMock())
    return mockSaveRecipe(url, method, data);
  return withSession((accessToken) =>
    saveRecipe(url, method, data, accessToken),
  );
}

/** One row of POST /ingredients/parse/: what a pasted line becomes. */
export type ParsedIngredient = {
  name: string;
  prefix: string;
  quantity: string;
  unit: string;
  optional: boolean;
};

/**
 * Pasted ingredient lines -> rows for the edit form. The backend asks Gemini,
 * whose key stays on the server, and saves nothing. Resolves with any HTTP
 * status (200: data.ingredients; 503: Gemini unavailable; 429: too many
 * calls); rejects only when the server cannot be reached.
 */
export function parseIngredients(
  text: string,
): Promise<{ status: number; data: unknown }> {
  // The DEV check first lets production builds drop the mock entirely
  const mock = import.meta.env.DEV && geminiMock();
  if (mock) return mockParseIngredients(mock);
  return withSession(async (accessToken) => {
    const response = await axiosClientNoIntercept.post(
      "/ingredients/parse/",
      JSON.stringify({ text }),
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        validateStatus: () => true,
      },
    );
    return { status: response.status, data: response.data };
  });
}

/**
 * Whether there is a usable session: an access token that has not expired, or
 * one renewed with the refresh token. Clears the tokens when neither works.
 */
export async function ensureSession(): Promise<boolean> {
  const { access, refresh } = $tokens.get();
  if (access && isTokenFresh(access)) return true;
  if (refresh && (await refreshAccessToken())) return true;
  $tokens.set({ refresh: "", access: "" });
  return false;
}

/** The import's state from GET /recipes/import/<task>/. */
export type RecipeImportResult =
  | { status: "pending" }
  | {
      status: "done";
      recipe: {
        title: string;
        instructions: string;
        cooking_time: number;
        servings: number;
        status: string;
        tags: string[];
        references: string[];
        ingredients: RecipeIngredient[];
      };
    }
  | { status: "saved" | "exists"; title: string }
  | { status: "failed"; reason: "extract" | "unavailable" | "error" };

/**
 * Starts importing a recipe from a link (POST /recipes/import/): the backend
 * queues the same Gemini import as the Telegram bot. With save, it stores the
 * recipe (as a draft) instead of returning it for review. 202: data.task to
 * poll with getRecipeImport; 409: a recipe already has the link (data.title).
 */
export function startRecipeImport(
  url: string,
  save: boolean,
): Promise<{ status: number; data: unknown }> {
  const mock = import.meta.env.DEV && geminiMock();
  if (mock) return mockStartRecipeImport(mock, url, save);
  return withSession(async (accessToken) => {
    const response = await axiosClientNoIntercept.post(
      "/recipes/import/",
      JSON.stringify({ url, save }),
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        validateStatus: () => true,
      },
    );
    return { status: response.status, data: response.data };
  });
}

/** The state of an import started with startRecipeImport. */
export function getRecipeImport(
  task: string,
): Promise<{ status: number; data: unknown }> {
  if (import.meta.env.DEV && geminiMock()) return mockGetRecipeImport();
  return withSession(async (accessToken) => {
    const response = await axiosClientNoIntercept.get(
      `/recipes/import/${encodeURIComponent(task)}/`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        validateStatus: () => true,
      },
    );
    return { status: response.status, data: response.data };
  });
}
