// Meal planner: the recipes picked on the home page, with the servings wanted
// for each, and the ingredients they need (per recipe, and grouped by
// ingredient for the shopping list). Pure functions: the plan itself lives in
// stores/plannerStore.ts and the recipes come from /planner-data.json.

import type { RecipeIngredient } from "@utils/interfaces";
import {
  formatNumber,
  getIngredientText,
  parseQuantity,
  scaleIngredientQuantity,
  splitPrefix,
  unitLabel,
  type NumberStyle,
} from "@utils/ingredients";
import { normalizeSearchText } from "@utils/recipeSearch";

/** What the planner needs of each recipe (written to /planner-data.json). */
export type PlannerRecipe = {
  slug: string;
  title: string;
  servings: number;
  ingredients: RecipeIngredient[];
  /** For the week menu (utils/weekMenu.ts) */
  tags?: string[];
  status?: string;
  cooking_time?: number;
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
      quantity: scaleIngredientQuantity(ingredient, factor),
    }),
    optional: Boolean(ingredient.optional),
  }));
}

// ---- Shopping list: ingredients grouped by name ----

// Units added up in the smaller one (and shown in the bigger one from 1000)
const UNIT_SCALE: Record<string, [base: string, factor: number]> = {
  kg: ["gr", 1000],
  l: ["ml", 1000],
};
const BIG_UNIT: Record<string, string> = { gr: "kg", ml: "l" };

/**
 * A total in grams or millilitres rounded up to an amount to buy: as it is
 * below 20 (a sachet of yeast), then to 5 below 250, to 10 below 1000 and to
 * 100 from there (2930 gr → 3 kg, 1640 gr → 1.7 kg).
 */
export function roundToBuy(value: number): number {
  if (value < 20) return value;
  const step = value < 250 ? 5 : value < 1000 ? 10 : 100;
  return Math.ceil(value / step - 1e-9) * step;
}

// Spoons and cups are added up together, in teaspoons (1 cucharada = 3
// cucharaditas, 1 taza = 16 cucharadas), and shown in one of the units used
const SPOON = "spoon";
const SPOON_SIZE: Record<string, number> = {
  teaspoon: 1,
  tablespoon: 3,
  cup: 48,
};

type Amount = {
  min: number;
  max: number;
  unit: string;
  /** The measure words before the name ("dientes de"); details are left out */
  prefix: string;
  /** Some part was written as a fraction ("1/2", "½") */
  fraction: boolean;
  /** Some part was written with decimals ("0.5"): no fractions then */
  decimals: boolean;
  /** For spoons: the units the recipes used (cup, tablespoon, teaspoon) */
  spoonUnits: Set<string>;
};

/**
 * The unit to show a spoon total in: the one used, if only one was; else
 * the biggest one used in which the total is a whole number of quarters
 * (2 cucharadas, not 6 cucharaditas; 1/2 taza), or the smallest one used.
 */
function spoonUnit(min: number, max: number, used: Set<string>): string {
  const units = [...used].sort((a, b) => SPOON_SIZE[b] - SPOON_SIZE[a]);
  if (units.length === 1) return units[0];
  const quarters = (teaspoons: number, unit: string) => {
    const value = (teaspoons / SPOON_SIZE[unit]) * 4;
    return Math.abs(value - Math.round(value)) < 0.01;
  };
  return (
    units.find((unit) => quarters(min, unit) && quarters(max, unit)) ??
    units[units.length - 1]
  );
}

export type PlanGroup = {
  /** Normalized name (no accents, lowercase): what the group is keyed by */
  key: string;
  /** The name as written in the recipes (the most common spelling) */
  name: string;
  /** What to buy for the required lines, e.g. ["300 gr", "2 cucharadas"] */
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
  if (unit === SPOON) {
    unit = spoonUnit(min, max, amount.spoonUnits);
    [min, max] = [min / SPOON_SIZE[unit], max / SPOON_SIZE[unit]];
    if (!amount.decimals) style = "slash";
  }
  const big = BIG_UNIT[unit];
  if (big) [min, max] = [roundToBuy(min), roundToBuy(max)];
  if (big && min >= 1000) {
    [min, max, unit] = [min / 1000, max / 1000, big];
    style = "decimal";
  }
  const quantity =
    min === max
      ? formatNumber(min, style)
      : `${formatNumber(min, style)}-${formatNumber(max, style)}`;
  return [quantity, unitLabel(unit, quantity), amount.prefix]
    .filter(Boolean)
    .join(" ");
}

/**
 * A measure as shown after the name in the list ("ajo: 4 dientes"): without
 * the joining "de" and a leading "un"/"una" ("una pizca de" → "pizca").
 */
export function measureLabel(before: string): string {
  return before
    .toLowerCase()
    .replace(/\s+(de|del|de la|de las|de los)$/, "")
    .replace(/^(un|una|unos|unas)\s+/, "")
    .trim();
}

/**
 * Adds the lines' quantities, per unit and measure ("2 dientes de" apart from
 * "1"); details after the name ("picado") don't split them. Text quantities
 * stay as they are.
 */
function totals(
  lines: { ingredient: RecipeIngredient; factor: number }[],
): string[] {
  const amounts = new Map<string, Amount>();
  const texts: string[] = [];
  for (const { ingredient, factor } of lines) {
    const prefix = measureLabel(
      splitPrefix(ingredient.ingredient?.prefix).before,
    );
    let unit = ingredient.unit || "al_gusto";
    if (unit === "al_gusto") {
      texts.push("al gusto");
      continue;
    }
    const parsed = parseQuantity(ingredient.quantity || "1");
    // A text quantity ("al gusto", "un puñado"): the measure first and no
    // unit, which a text amount doesn't need ("gajos al gusto", not "al
    // gusto gajos"; "cantidad necesaria", not "cantidad necesaria ml")
    if (!parsed) {
      texts.push(
        [prefix, ingredient.quantity?.trim().toLowerCase()]
          .filter(Boolean)
          .join(" "),
      );
      continue;
    }
    let scale = factor;
    const used = unit;
    const base = UNIT_SCALE[unit];
    if (base) [unit, scale] = [base[0], factor * base[1]];
    if (SPOON_SIZE[unit]) [unit, scale] = [SPOON, factor * SPOON_SIZE[unit]];
    const key = `${unit}|${prefix}`;
    const amount = amounts.get(key) ?? {
      min: 0,
      max: 0,
      unit,
      prefix,
      fraction: false,
      decimals: false,
      spoonUnits: new Set<string>(),
    };
    if (unit === SPOON) amount.spoonUnits.add(used);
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
 * and accents ("Sal" and "sal", "dientes de ajo" and "ajo picado" each go together), in
 * alphabetical order. Quantities with the same unit are added up (spoons
 * and cups together).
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
            quantity: scaleIngredientQuantity(l.ingredient, l.factor),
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

/**
 * A link that opens Telegram with the shopping list ready to send: the
 * bot's /add command on the first line, then one product per line.
 */
export function telegramListUrl(
  groups: PlanGroup[],
  have: string[] = [],
): string {
  const text = `/add\n${shoppingListText(groups, have)}`;
  return `tg://msg?text=${encodeURIComponent(text)}`;
}
