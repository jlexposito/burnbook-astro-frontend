import type { RecipeIngredient } from "@utils/interfaces";

const UNIT_TRANSLATIONS: Record<string, string> = {
  cup: "taza(s) de",
  tablespoon: "cucharada(s) de",
  teaspoon: "cucharadita(s) de",
  unit: "",
};

function translateUnit(unit: string): string {
  return UNIT_TRANSLATIONS[unit] ?? unit;
}

function prefix(recipeIngredient: RecipeIngredient): string {
  const recipePrefix = (
    recipeIngredient?.ingredient?.prefix || ""
  ).toLowerCase();
  return recipePrefix.endsWith(" ") ? recipePrefix : `${recipePrefix} `;
}

function name(recipeIngredient: RecipeIngredient): string {
  return (recipeIngredient?.ingredient?.name || "").toLowerCase();
}

/** Human-readable line for an ingredient, e.g. "2 cucharada(s) de aceite de oliva". */
export function getIngredientText(recipeIngredient: RecipeIngredient): string {
  const quantity = recipeIngredient?.quantity || "1";
  const fullName = prefix(recipeIngredient) + name(recipeIngredient);
  const unit = recipeIngredient?.unit || "al_gusto";
  if (unit === "al_gusto") return `${fullName} al gusto`;
  if (unit === "unit" && parseInt(quantity) === 1) return fullName;
  return `${quantity} ${translateUnit(unit)} ${fullName}`;
}
