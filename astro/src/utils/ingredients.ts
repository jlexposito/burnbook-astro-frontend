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

function fullName(recipeIngredient: RecipeIngredient): string {
  const { prefix = "", name = "" } = recipeIngredient?.ingredient ?? {};
  return [prefix.trim(), name.trim()].filter(Boolean).join(" ").toLowerCase();
}

/**
 * Human-readable line for an ingredient, e.g. "2 cucharada(s) de aceite de oliva",
 * or "(opcional) 2 cucharada(s) de aceite de oliva" for an optional one.
 */
export function getIngredientText(recipeIngredient: RecipeIngredient): string {
  const text = ingredientText(recipeIngredient);
  return recipeIngredient?.optional ? `(opcional) ${text}` : text;
}

function ingredientText(recipeIngredient: RecipeIngredient): string {
  const quantity = recipeIngredient?.quantity || "1";
  const name = fullName(recipeIngredient);
  const unit = recipeIngredient?.unit || "al_gusto";
  if (unit === "al_gusto") return `${name} al gusto`;
  if (unit === "unit" && parseInt(quantity) === 1) return name;
  return [quantity, translateUnit(unit), name].filter(Boolean).join(" ");
}
