import type { RecipeSummary } from "@utils/interfaces";

/** Lowercase, without accents: "Limón" and "limon" match. */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function words(query: string): string[] {
  return normalizeSearchText(query).split(/\s+/).filter(Boolean);
}

/**
 * Recipes matching the search box: every word of the query must appear in the
 * title, an ingredient or a tag (not necessarily the same one). Recipes whose
 * title contains all the words come first; otherwise the order is kept.
 */
export function searchRecipes<T extends RecipeSummary>(
  recipes: T[],
  query: string,
): T[] {
  const terms = words(query);
  if (terms.length === 0) return recipes;

  const inTitle: T[] = [];
  const elsewhere: T[] = [];
  for (const recipe of recipes) {
    const title = normalizeSearchText(recipe.title);
    const rest = normalizeSearchText(
      [...recipe.ingredients, ...recipe.tags].join(" | "),
    );
    if (terms.every((term) => title.includes(term))) inTitle.push(recipe);
    else if (terms.every((term) => title.includes(term) || rest.includes(term)))
      elsewhere.push(recipe);
  }
  return [...inTitle, ...elsewhere];
}
