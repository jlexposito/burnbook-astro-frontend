/**
 * A recipe's nutrition per 100 g of the finished dish, as the API gives it
 * (estimated on import). As on Spanish labels, carbs exclude fiber.
 */
export interface NutritionFields {
  kcal_100g?: number | null;
  protein_100g?: number | null;
  carbs_100g?: number | null;
  fat_100g?: number | null;
  fiber_100g?: number | null;
}

export type NutrientKey = "protein" | "carbs" | "fat";

export interface NutrientRow {
  key: NutrientKey;
  label: string;
  grams: number;
  /** Its bar's length: a whole percentage of the scale (1-100), or 0 */
  bar: number;
  /** Carbs only: the fiber, drawn as a second part right after the carbs.
   * `bar + fiber.bar` is never over 100. */
  fiber?: { grams: number; bar: number };
}

export interface NutritionBreakdown {
  kcal: number;
  rows: NutrientRow[];
}

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * The recipe's nutrients with their bar lengths on one shared scale, or null
 * when it has no nutrition (older recipes, or an import that couldn't estimate
 * it). Carbs exclude fiber, as on Spanish labels; the carbs row carries the
 * fiber as a second part of its bar, so the longest bar (protein, carbs plus
 * fiber, or fat) fills the scale. Fiber is optional.
 */
export function nutritionBreakdown(
  recipe: NutritionFields,
): NutritionBreakdown | null {
  const { kcal_100g: kcal, protein_100g, carbs_100g, fat_100g } = recipe;
  if (![kcal, protein_100g, carbs_100g, fat_100g].every(isNumber)) return null;
  const protein = protein_100g as number;
  const carbs = carbs_100g as number;
  const fat = fat_100g as number;
  const fiber = isNumber(recipe.fiber_100g) ? recipe.fiber_100g : null;

  const largest = Math.max(protein, carbs + (fiber ?? 0), fat);
  // A small amount still shows a sliver; nothing draws nothing
  const length = (grams: number) =>
    grams > 0 ? Math.max(1, Math.round((grams / largest) * 100)) : 0;

  const carbsRow: NutrientRow = {
    key: "carbs",
    label: "Hidratos de carbono",
    grams: carbs,
    bar: length(carbs),
  };
  if (fiber !== null) {
    // Both parts from the rounded total, so the row ends where carbs + fiber
    // ends on the scale
    const total = length(carbs + fiber);
    let fiberBar = total - carbsRow.bar;
    if (fiber > 0 && fiberBar < 1) {
      fiberBar = 1;
      if (carbsRow.bar + fiberBar > 100) carbsRow.bar -= 1;
    }
    carbsRow.fiber = { grams: fiber, bar: fiber > 0 ? fiberBar : 0 };
  }

  return {
    kcal: kcal as number,
    rows: [
      {
        key: "protein",
        label: "Proteínas",
        grams: protein,
        bar: length(protein),
      },
      carbsRow,
      { key: "fat", label: "Grasas", grams: fat, bar: length(fat) },
    ],
  };
}

const grams = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const kcal = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 });

/** "12,8 g", "5 g" */
export const formatGrams = (value: number): string =>
  `${grams.format(value)} g`;

/** "164", "1.020" */
export const formatKcal = (value: number): string => kcal.format(value);

/** kilojoules from kilocalories, with the factor of EU food labels */
export const kcalToKj = (value: number): number => value * 4.184;

/** "686", the kilojoules of `value` kcal ("1.020" from 1000 kcal = "4.184") */
export const formatKj = (value: number): string => kcal.format(kcalToKj(value));
