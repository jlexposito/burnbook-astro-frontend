import { persistentAtom } from "@nanostores/persistent";

import { decodeWeekMenu, emptyMenu, type WeekMenu } from "@utils/weekMenu";

// The week menu (/semana), kept in localStorage like the plan, so it is
// still there after adding it to the plan or coming back another day
export const $weekMenu = persistentAtom<WeekMenu>("weekMenu", emptyMenu(), {
  encode: JSON.stringify,
  decode: decodeWeekMenu,
});

export function updateWeekMenu(change: Partial<WeekMenu>) {
  // A plain copy: the change is often built from the page's Solid store
  // (useStore), which updates its objects in place, and a menu sharing them
  // would show stale meals (a swapped recipe in both places)
  $weekMenu.set(JSON.parse(JSON.stringify({ ...$weekMenu.get(), ...change })));
}
