import type { APIRoute } from "astro";
import { getCollection } from "astro:content";

import type { PlannerRecipe } from "@utils/planner";

// What the planner (/plan) needs of every recipe, written at build time and
// fetched only when the planner is open, so the home page stays small.
export const GET: APIRoute = async () => {
  const recipes = await getCollection("recipes");
  const data: PlannerRecipe[] = recipes.map((r) => ({
    slug: r.id,
    title: r.data.title,
    servings: r.data.servings,
    // For the week menu (/semana): which recipes fit and the time they take
    tags: r.data.tags,
    status: r.data.status,
    cooking_time: r.data.cooking_time,
    ingredients: r.data.ingredients.map((i) => ({
      quantity: i.quantity,
      unit: i.unit,
      optional: i.optional,
      ingredient: { name: i.ingredient.name, prefix: i.ingredient.prefix },
    })),
  }));
  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json" },
  });
};
