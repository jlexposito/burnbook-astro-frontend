import type { APIRoute } from "astro";

import { getIngredients, getUnits } from "@utils/api";

// Snapshot of the recipe form's option lists, written at build time so the
// edit and new pages don't wait for the API (see getFormOptions in utils/api.ts).
// A list the API failed to return is null, and the form then asks the API.
export const GET: APIRoute = async () => {
  const [ingredients, units] = await Promise.all([
    getIngredients(),
    getUnits(),
  ]);
  return new Response(JSON.stringify({ ingredients, units }), {
    headers: { "Content-Type": "application/json" },
  });
};
