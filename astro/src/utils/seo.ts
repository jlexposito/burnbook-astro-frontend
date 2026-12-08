import type { CollectionEntry } from "astro:content";

import { getIngredientText } from "@utils/ingredients";
import { getOptimizedImage } from "@utils/images/getOptimizedImage";

type RecipeData = CollectionEntry<"recipes">["data"];

export const SITE_DESCRIPTION =
  "Una colección de recetas que cocinamos y nos encanta compartir, siempre con un enlace a la receta original.";

const MAX_DESCRIPTION_LENGTH = 160;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).replace(/[\s,.;:]+\S*$/, "")}…`;
}

/** Short summary for <meta name="description"> and social previews. */
export function recipeDescription(recipe: RecipeData): string {
  const ingredients = recipe.ingredients
    .map((i) => i.ingredient.name.toLowerCase())
    .join(", ");
  const summary = `${recipe.title}: ${recipe.servings} raciones, ${recipe.cooking_time} minutos.`;
  return truncate(
    ingredients ? `${summary} Ingredientes: ${ingredients}.` : summary,
    MAX_DESCRIPTION_LENGTH,
  );
}

/** Absolute JPEG URL (best supported by link previews) for a recipe image. */
export function shareImageUrl(image?: string | null): string | undefined {
  const filename = image || import.meta.env.PUBLIC_DEFAULT_IMAGE;
  if (!filename) return undefined;
  const jpeg = getOptimizedImage(filename, "full").sources.find(
    (source) => source.type === "jpeg",
  );
  return jpeg?.src;
}

/** Steps of a numbered Markdown list ("1. …"), stripped of Markdown syntax. */
function recipeSteps(markdown: string | undefined): string[] {
  if (!markdown) return [];
  return [...markdown.matchAll(/^\s*\d+\.\s+(.+)$/gm)].map(([, step]) =>
    step
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links → text
      .replace(/[*_`]+/g, "") // emphasis / code marks
      .trim(),
  );
}

/** schema.org Recipe (JSON-LD) for search engines. */
export function recipeJsonLd(
  recipe: RecipeData,
  { url, body }: { url: string; body?: string },
): Record<string, unknown> {
  const image = shareImageUrl(recipe.image);
  const steps = recipeSteps(body);
  const references = recipe.references.filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: recipe.title,
    url,
    description: recipeDescription(recipe),
    inLanguage: "es",
    ...(image && { image: [image] }),
    datePublished: recipe.created,
    dateModified: recipe.updated,
    totalTime: `PT${recipe.cooking_time}M`,
    recipeYield: String(recipe.servings),
    recipeIngredient: recipe.ingredients.map((i) =>
      getIngredientText(i).trim(),
    ),
    ...(recipe.tags.length && { keywords: recipe.tags.join(", ") }),
    ...(steps.length && {
      recipeInstructions: steps.map((text) => ({
        "@type": "HowToStep",
        text,
      })),
    }),
    // Credit the original recipe(s) this one is based on
    ...(references.length && { isBasedOn: references }),
  };
}
