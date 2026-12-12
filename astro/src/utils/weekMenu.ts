// Week menu (/semana): lunch and dinner for seven days, picked from the
// recipes with the allowed tags, then added to the plan (stores/plannerStore)
// for the shopping list. Pure functions: the menu itself lives in
// stores/weekMenuStore.ts and the recipes come from /planner-data.json.

import { clampServings, type Plan, type PlannerRecipe } from "@utils/planner";

export const DAYS = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
] as const;
export const MEALS = ["Comida", "Cena"] as const;
export const SLOT_COUNT = DAYS.length * MEALS.length;

// Recipes tagged for that meal go there first
const MEAL_TAG = ["comida", "cena"];

/** The tags the home page also starts with */
export const DEFAULT_TAGS = ["principal"];

/** One meal: the recipe's slug (null: nothing planned), pinned or not */
export type Slot = { slug: string | null; locked: boolean };

export type WeekMenu = {
  /** Allowed tags: a recipe with any of them fits (none chosen: all fit) */
  tags: string[];
  triedOnly: boolean;
  /** People at each meal: the servings of each recipe */
  people: number;
  /** Lunch and dinner, Monday to Sunday: slot = day * 2 + meal */
  slots: Slot[];
};

export const emptySlots = (): Slot[] =>
  Array.from({ length: SLOT_COUNT }, () => ({ slug: null, locked: false }));

export const emptyMenu = (): WeekMenu => ({
  tags: [...DEFAULT_TAGS],
  triedOnly: true,
  people: 2,
  slots: emptySlots(),
});

/** The stored menu, checked like the plan (localStorage is the browser's) */
export function decodeWeekMenu(raw: string): WeekMenu {
  const menu = emptyMenu();
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return menu;
    const v = value as Record<string, unknown>;
    if (Array.isArray(v.tags))
      menu.tags = v.tags.filter((t): t is string => typeof t === "string");
    if (typeof v.triedOnly === "boolean") menu.triedOnly = v.triedOnly;
    if (typeof v.people === "number") menu.people = clampServings(v.people);
    if (Array.isArray(v.slots) && v.slots.length === SLOT_COUNT)
      menu.slots = v.slots.map((slot) => {
        const s = (slot ?? {}) as Record<string, unknown>;
        return {
          slug: typeof s.slug === "string" ? s.slug : null,
          locked: s.locked === true,
        };
      });
  } catch {
    // Unreadable: a fresh menu
  }
  return menu;
}

const isTried = (recipe: PlannerRecipe) =>
  recipe.status?.toLowerCase() === "tried";

/** The recipes that fit the menu's tags and "only cooked" */
export function candidates(
  recipes: PlannerRecipe[],
  menu: Pick<WeekMenu, "tags" | "triedOnly">,
): PlannerRecipe[] {
  return recipes.filter(
    (recipe) =>
      (!menu.triedOnly || isTried(recipe)) &&
      (menu.tags.length === 0 ||
        menu.tags.some((tag) => recipe.tags?.includes(tag))),
  );
}

/** Every tag, with how many recipes have it (respecting "only cooked") */
export function tagCounts(
  recipes: PlannerRecipe[],
  triedOnly: boolean,
): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const recipe of recipes)
    if (!triedOnly || isTried(recipe))
      for (const tag of recipe.tags ?? [])
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/**
 * A recipe for slot `index`: one not in the week yet if possible, tagged for
 * that meal if possible, else the one used least; never `exclude` while
 * there is another. Null when nothing fits.
 */
export function pickRecipe(
  pool: PlannerRecipe[],
  slots: Slot[],
  index: number,
  random: () => number = Math.random,
  exclude: string | null = null,
): string | null {
  const choices =
    pool.length > 1 ? pool.filter((r) => r.slug !== exclude) : pool;
  if (choices.length === 0) return null;
  const used = new Map<string, number>();
  slots.forEach((slot, i) => {
    if (slot.slug && i !== index)
      used.set(slot.slug, (used.get(slot.slug) ?? 0) + 1);
  });
  const fewest = Math.min(...choices.map((r) => used.get(r.slug) ?? 0));
  const leastUsed = choices.filter((r) => (used.get(r.slug) ?? 0) === fewest);
  const mealTag = MEAL_TAG[index % MEALS.length];
  const forMeal = leastUsed.filter((r) => r.tags?.includes(mealTag));
  const from = forMeal.length > 0 ? forMeal : leastUsed;
  return from[Math.floor(random() * from.length)].slug;
}

/** A new menu: every slot that isn't pinned gets a recipe, in order */
export function generateSlots(
  pool: PlannerRecipe[],
  slots: Slot[],
  random: () => number = Math.random,
): Slot[] {
  // Pinned slots first, so the rest avoid repeating them
  const next = slots.map((slot) =>
    slot.locked ? slot : { slug: null, locked: false },
  );
  next.forEach((slot, index) => {
    if (!slot.locked) slot.slug = pickRecipe(pool, next, index, random);
  });
  return next;
}

/**
 * The meal at `from` moved to `to` (dragged there): with a recipe already at
 * `to` the two swap; a pin goes with its recipe. A pinned meal can't be
 * replaced: nothing changes then.
 */
export function moveSlot(slots: Slot[], from: number, to: number): Slot[] {
  if (from === to || !slots[from] || !slots[to] || slots[to].locked)
    return slots;
  // New objects: the page's store updates the old ones in place
  const next = [...slots];
  next[from] = { ...slots[to] };
  next[to] = { ...slots[from] };
  return next;
}

/**
 * The menu as plan entries: each recipe's servings are the people times the
 * meals it covers.
 */
export function menuToPlan(menu: Pick<WeekMenu, "slots" | "people">): Plan {
  const plan: Plan = {};
  for (const { slug } of menu.slots)
    if (slug) plan[slug] = (plan[slug] ?? 0) + menu.people;
  for (const slug in plan) plan[slug] = clampServings(plan[slug]);
  return plan;
}

/** The plan with the menu added: servings of a recipe in both add up */
export function addMenuToPlan(plan: Plan, menuPlan: Plan): Plan {
  const result: Plan = { ...plan };
  for (const [slug, servings] of Object.entries(menuPlan))
    result[slug] = clampServings((result[slug] ?? 0) + servings);
  return result;
}
