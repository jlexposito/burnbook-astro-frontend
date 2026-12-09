import type { CollectionEntry } from "astro:content";
import type { RecipeSummary } from "./interfaces";

export function adaptRecipes(
  recipes: CollectionEntry<"recipes">[],
): RecipeSummary[] {
  return recipes.map((r) => ({
    slug: r.id,
    title: r.data.title,
    ...(r.data.status && { status: r.data.status }),
    image: r.data.image ?? "",
    cooking_time: r.data.cooking_time,
    servings: r.data.servings,
    tags: r.data.tags ?? [],
    // The cards list only what the recipe needs: optional ingredients are left out
    ingredients: r.data.ingredients
      .filter((i) => !i.optional)
      .map((i) => i.ingredient.name.toLowerCase()),
  }));
}
