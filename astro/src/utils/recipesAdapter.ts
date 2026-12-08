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
    tags: r.data.tags ?? [],
    ingredients: r.data.ingredients.map((i) => i.ingredient.name.toLowerCase()),
  }));
}
