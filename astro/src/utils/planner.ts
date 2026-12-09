// Meal planner: the recipes picked on the home page, with the servings wanted
// for each, and the ingredients they need (per recipe, and grouped by
// ingredient for the shopping list). Pure functions: the plan itself lives in
// stores/plannerStore.ts and the recipes come from /planner-data.json.

import type { RecipeIngredient } from "@utils/interfaces";
import {
  formatNumber,
  getIngredientText,
  parseQuantity,
  scaleQuantity,
  type NumberStyle,
} from "@utils/ingredients";
import { normalizeSearchText } from "@utils/recipeSearch";

/** What the planner needs of each recipe (written to /planner-data.json). */
export type PlannerRecipe = {
  slug: string;
  title: string;
  servings: number;
  ingredients: RecipeIngredient[];
};

/** The plan: servings wanted per recipe slug, in the order they were added. */
export type Plan = Record<string, number>;

export const MIN_SERVINGS = 1;
export const MAX_SERVINGS = 50;

export function clampServings(servings: number): number {
  if (!Number.isFinite(servings)) return MIN_SERVINGS;
  return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.round(servings)));
}

// localStorage is the browser's to change (devtools, an old version of the
// site): what is read back is checked, and anything unexpected is dropped
// instead of breaking the page.

/** The stored plan: only slug → number entries; {} when unreadable. */
export function decodePlan(raw: string): Plan {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, number] =>
          typeof entry[1] === "number" && Number.isFinite(entry[1]),
      ),
    );
  } catch {
    return {};
  }
}

/** The stored ticked lines: only strings; [] when unreadable. */
export function decodeChecked(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter((key): key is string => typeof key === "string")
      : [];
  } catch {
    return [];
  }
}

/** A recipe's servings, or 1 when the recipe says 0 or nothing. */
export function baseServings(recipe: Pick<PlannerRecipe, "servings">): number {
  return recipe.servings > 0 ? recipe.servings : 1;
}

/** The plan's recipes, in plan order, skipping slugs that no longer exist. */
export function planRecipes(
  plan: Plan,
  recipes: PlannerRecipe[],
): { recipe: PlannerRecipe; servings: number }[] {
  const bySlug = new Map(recipes.map((r) => [r.slug, r]));
  return Object.entries(plan).flatMap(([slug, servings]) => {
    const recipe = bySlug.get(slug);
    return recipe ? [{ recipe, servings: clampServings(servings) }] : [];
  });
}

/** One line of a recipe's ingredient list for the planned servings. */
export type PlannedLine = {
  text: string;
  optional: boolean;
};

/**
 * A quantity for `factor` times the servings. Counted items ("3 huevos") use
 * kitchen fractions ("2 1/3", not "2.33"); the rest keep their notation.
 */
function scaledQuantity(ingredient: RecipeIngredient, factor: number): string {
  const quantity = ingredient.quantity ?? "";
  if (factor === 1 || ingredient.unit !== "unit") {
    return scaleQuantity(quantity, factor);
  }
  const parsed = parseQuantity(quantity);
  if (!parsed) return quantity;
  const [min, max] = [parsed.min * factor, parsed.max * factor];
  return min === max
    ? formatNumber(min, "slash")
    : `${formatNumber(min, "slash")}-${formatNumber(max, "slash")}`;
}

/** A recipe's ingredients for `servings` (as on the recipe page). */
export function recipeLines(
  recipe: PlannerRecipe,
  servings: number,
): PlannedLine[] {
  const factor = servings / baseServings(recipe);
  return recipe.ingredients.map((ingredient) => ({
    text: getIngredientText({
      ...ingredient,
      optional: false,
      quantity: scaledQuantity(ingredient, factor),
    }),
    optional: Boolean(ingredient.optional),
  }));
}

// ---- Shopping list: ingredients grouped by name ----

const UNIT_LABELS: Record<string, string> = {
  cup: "taza(s)",
  tablespoon: "cucharada(s)",
  teaspoon: "cucharadita(s)",
  unit: "",
};

// Units added up in the smaller one (and shown in the bigger one from 1000)
const UNIT_SCALE: Record<string, [base: string, factor: number]> = {
  kg: ["gr", 1000],
  l: ["ml", 1000],
};
const BIG_UNIT: Record<string, string> = { gr: "kg", ml: "l" };

type Amount = {
  min: number;
  max: number;
  unit: string;
  prefix: string;
  /** Some part was written as a fraction ("1/2", "½") */
  fraction: boolean;
  /** Some part was written with decimals ("0.5"): no fractions then */
  decimals: boolean;
};

export type PlanGroup = {
  /** Normalized name (no accents, lowercase): what the group is keyed by */
  key: string;
  /** The name as written in the recipes (the most common spelling) */
  name: string;
  /** What to buy for the required lines, e.g. ["300 gr", "2 cucharada(s)"] */
  total: string[];
  /** What the optional lines add, shown apart */
  optionalTotal: string[];
  /** Every recipe line in the group */
  sources: { slug: string; title: string; text: string; optional: boolean }[];
};

function formatAmount(amount: Amount): string {
  let { min, max, unit } = amount;
  // Counted items are bought whole: 2 1/3 mangos → 3
  if (unit === "unit")
    [min, max] = [Math.ceil(min - 1e-9), Math.ceil(max - 1e-9)];
  let style: NumberStyle =
    amount.fraction && !amount.decimals ? "slash" : "decimal";
  const big = BIG_UNIT[unit];
  if (big && min >= 1000) {
    [min, max, unit] = [min / 1000, max / 1000, big];
    style = "decimal";
  }
  const quantity =
    min === max
      ? formatNumber(min, style)
      : `${formatNumber(min, style)}-${formatNumber(max, style)}`;
  const label = UNIT_LABELS[unit] ?? unit;
  return [quantity, label, amount.prefix].filter(Boolean).join(" ");
}

/** Adds the lines' quantities, per unit and prefix; text quantities as they are. */
function totals(
  lines: { ingredient: RecipeIngredient; factor: number }[],
): string[] {
  const amounts = new Map<string, Amount>();
  const texts: string[] = [];
  for (const { ingredient, factor } of lines) {
    const prefix = ingredient.ingredient?.prefix?.trim().toLowerCase() ?? "";
    let unit = ingredient.unit || "al_gusto";
    if (unit === "al_gusto") {
      texts.push("al gusto");
      continue;
    }
    const parsed = parseQuantity(ingredient.quantity || "1");
    if (!parsed) {
      const label = UNIT_LABELS[unit] ?? unit;
      texts.push(
        [ingredient.quantity, label, prefix].filter(Boolean).join(" "),
      );
      continue;
    }
    let scale = factor;
    const base = UNIT_SCALE[unit];
    if (base) [unit, scale] = [base[0], factor * base[1]];
    const key = `${unit}|${prefix}`;
    const amount = amounts.get(key) ?? {
      min: 0,
      max: 0,
      unit,
      prefix,
      fraction: false,
      decimals: false,
    };
    amount.min += parsed.min * scale;
    amount.max += parsed.max * scale;
    // Whole numbers ("1", "200") go with either notation
    if (parsed.style !== "decimal") amount.fraction = true;
    else if (!Number.isInteger(parsed.min) || !Number.isInteger(parsed.max))
      amount.decimals = true;
    amounts.set(key, amount);
  }
  return [...[...amounts.values()].map(formatAmount), ...new Set(texts)];
}

/**
 * The plan's ingredients grouped by name, ignoring the prefix and the case
 * and accents ("Sal", "sal", "diente de ajo" and "ajo" each go together), in
 * alphabetical order. Quantities with the same unit are added up.
 */
export function groupIngredients(
  planned: { recipe: PlannerRecipe; servings: number }[],
): PlanGroup[] {
  type Line = {
    ingredient: RecipeIngredient;
    factor: number;
    slug: string;
    title: string;
  };
  const groups = new Map<
    string,
    { names: Map<string, number>; lines: Line[] }
  >();

  for (const { recipe, servings } of planned) {
    const factor = servings / baseServings(recipe);
    for (const ingredient of recipe.ingredients) {
      const name = ingredient.ingredient?.name?.trim().toLowerCase() ?? "";
      if (!name) continue;
      const key = normalizeSearchText(name);
      const group = groups.get(key) ?? { names: new Map(), lines: [] };
      group.names.set(name, (group.names.get(name) ?? 0) + 1);
      group.lines.push({
        ingredient,
        factor,
        slug: recipe.slug,
        title: recipe.title,
      });
      groups.set(key, group);
    }
  }

  return [...groups.entries()]
    .map(([key, { names, lines }]) => {
      const name = [...names.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return {
        key,
        name,
        total: totals(lines.filter((l) => !l.ingredient.optional)),
        optionalTotal: totals(lines.filter((l) => l.ingredient.optional)),
        sources: lines.map((l) => ({
          slug: l.slug,
          title: l.title,
          text: getIngredientText({
            ...l.ingredient,
            optional: false,
            quantity: scaledQuantity(l.ingredient, l.factor),
          }),
          optional: Boolean(l.ingredient.optional),
        })),
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key, "es"));
}

/**
 * The shopping list as plain text, to copy and paste, without the groups in
 * `have` (keys of what the cook already has).
 */
export function shoppingListText(
  groups: PlanGroup[],
  have: string[] = [],
): string {
  return groups
    .filter((group) => !have.includes(group.key))
    .map((group) => {
      const parts = [group.total.join(" + ")];
      if (group.optionalTotal.length)
        parts.push(`opcional: ${group.optionalTotal.join(" + ")}`);
      const amounts = parts.filter(Boolean).join(", ");
      return `- ${group.name}${amounts ? `: ${amounts}` : ""}`;
    })
    .join("\n");
}
