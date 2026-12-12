import { persistentAtom } from "@nanostores/persistent";

import {
  clampServings,
  decodeChecked,
  decodePlan,
  type Plan,
} from "@utils/planner";

// The meal plan (recipe slug → servings), kept in localStorage so it survives
// reloads and moving between the home page and /plan.
export const $plan = persistentAtom<Plan>(
  "plan",
  {},
  { encode: JSON.stringify, decode: decodePlan },
);

// Shopping list lines already ticked off (group keys)
export const $planChecked = persistentAtom<string[]>("planChecked", [], {
  encode: JSON.stringify,
  decode: decodeChecked,
});

export function addToPlan(slug: string, servings: number) {
  $plan.set({ ...$plan.get(), [slug]: clampServings(servings) });
}

export function removeFromPlan(slug: string) {
  const { [slug]: _removed, ...rest } = $plan.get();
  $plan.set(rest);
}

export function setPlanServings(slug: string, servings: number) {
  if (!(slug in $plan.get())) return;
  $plan.set({ ...$plan.get(), [slug]: clampServings(servings) });
}

/** Puts `plan` in place of the current one (the week menu's "Sustituir") */
export function setPlan(plan: Plan) {
  $plan.set(plan);
  $planChecked.set([]);
}

export function clearPlan() {
  $plan.set({});
  $planChecked.set([]);
}

/** Unticks every shopping-list line (Desmarcar todo). */
export function uncheckAllPlanItems() {
  $planChecked.set([]);
}

export function togglePlanChecked(key: string) {
  const checked = $planChecked.get();
  $planChecked.set(
    checked.includes(key)
      ? checked.filter((k) => k !== key)
      : [...checked, key],
  );
}
