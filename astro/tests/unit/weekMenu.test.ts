import { describe, expect, it } from "vitest";

import type { PlannerRecipe } from "@utils/planner";
import {
  addMenuToPlan,
  candidates,
  decodeWeekMenu,
  emptySlots,
  generateSlots,
  menuToPlan,
  moveSlot,
  pickRecipe,
  SLOT_COUNT,
  tagCounts,
} from "@utils/weekMenu";

const recipe = (
  slug: string,
  tags: string[],
  status = "Tried",
): PlannerRecipe => ({
  slug,
  title: slug,
  servings: 2,
  ingredients: [],
  tags,
  status,
});

const RECIPES = [
  recipe("lentejas", ["principal", "comida"]),
  recipe("crema", ["principal", "cena"]),
  recipe("pollo", ["principal"]),
  recipe("flan", ["postre"]),
  recipe("nuevo", ["principal"], "New"),
];

// Deterministic: always the first choice
const first = () => 0;

describe("candidates and tagCounts", () => {
  it("keeps recipes with any allowed tag, cooked ones if asked", () => {
    const slugs = (tags: string[], triedOnly: boolean) =>
      candidates(RECIPES, { tags, triedOnly }).map((r) => r.slug);
    expect(slugs(["principal"], true)).toEqual(["lentejas", "crema", "pollo"]);
    expect(slugs(["principal"], false)).toContain("nuevo");
    expect(slugs(["postre", "cena"], true)).toEqual(["crema", "flan"]);
    expect(slugs([], true)).toHaveLength(4);
  });

  it("counts tags, alphabetically", () => {
    expect(tagCounts(RECIPES, true)).toEqual([
      { name: "cena", count: 1 },
      { name: "comida", count: 1 },
      { name: "postre", count: 1 },
      { name: "principal", count: 3 },
    ]);
  });
});

describe("pickRecipe and generateSlots", () => {
  const pool = candidates(RECIPES, { tags: ["principal"], triedOnly: true });

  it("prefers the meal's tag: comida at lunch, cena at dinner", () => {
    expect(pickRecipe(pool, emptySlots(), 0, first)).toBe("lentejas");
    expect(pickRecipe(pool, emptySlots(), 1, first)).toBe("crema");
  });

  it("uses every recipe before repeating one, and evenly", () => {
    const slots = generateSlots(pool, emptySlots(), first);
    expect(slots).toHaveLength(SLOT_COUNT);
    const counts = new Map<string, number>();
    for (const { slug } of slots)
      counts.set(slug!, (counts.get(slug!) ?? 0) + 1);
    // 14 meals over 3 recipes: 4 or 5 times each
    expect([...counts.values()].sort()).toEqual([4, 5, 5]);
    expect(slots.slice(0, 3).map((s) => s.slug)).toEqual([
      "lentejas",
      "crema",
      "pollo",
    ]);
  });

  it("keeps pinned meals and avoids repeating them", () => {
    const big = Array.from({ length: 20 }, (_, i) =>
      recipe(`r${i}`, ["principal"]),
    );
    const pinned = emptySlots();
    pinned[5] = { slug: "r0", locked: true };
    const slots = generateSlots(big, pinned, Math.random);
    expect(slots[5]).toEqual({ slug: "r0", locked: true });
    expect(slots.filter((s) => s.slug === "r0")).toHaveLength(1);
    expect(new Set(slots.map((s) => s.slug)).size).toBe(SLOT_COUNT);
  });

  it("gives another recipe when asked, unless there is only one", () => {
    const slots = generateSlots(pool, emptySlots(), first);
    expect(pickRecipe(pool, slots, 0, first, slots[0].slug)).not.toBe(
      slots[0].slug,
    );
    expect(pickRecipe([RECIPES[0]], slots, 0, first, "lentejas")).toBe(
      "lentejas",
    );
    expect(pickRecipe([], slots, 0, first)).toBeNull();
  });
});

describe("moveSlot", () => {
  it("moves a meal to an empty one, or swaps it with a planned one", () => {
    const slots = emptySlots();
    slots[3] = { slug: "pollo", locked: true }; // martes, cena
    slots[6] = { slug: "crema", locked: false }; // jueves, comida
    const moved = moveSlot(slots, 3, 7);
    expect(moved[7]).toEqual({ slug: "pollo", locked: true });
    expect(moved[3]).toEqual({ slug: null, locked: false });
    const swapped = moveSlot(slots, 3, 6);
    expect(swapped[6]).toEqual({ slug: "pollo", locked: true });
    expect(swapped[3]).toEqual({ slug: "crema", locked: false });
    // The original is left alone, and nothing changes for the same meal
    expect(slots[3].slug).toBe("pollo");
    expect(moveSlot(slots, 3, 3)).toBe(slots);
  });

  it("never replaces a pinned meal", () => {
    const slots = emptySlots();
    slots[0] = { slug: "lentejas", locked: false };
    slots[1] = { slug: "crema", locked: true };
    expect(moveSlot(slots, 0, 1)).toBe(slots);
    // The pinned one itself can move, pin and all
    expect(moveSlot(slots, 1, 2)[2]).toEqual({ slug: "crema", locked: true });
  });
});

describe("into the plan", () => {
  it("gives each recipe people × meals servings, and adds to the plan", () => {
    const slots = emptySlots();
    slots[0].slug = "lentejas";
    slots[3].slug = "lentejas";
    slots[1].slug = "crema";
    const menuPlan = menuToPlan({ slots, people: 2 });
    expect(menuPlan).toEqual({ lentejas: 4, crema: 2 });
    expect(addMenuToPlan({ crema: 3, flan: 6 }, menuPlan)).toEqual({
      crema: 5,
      flan: 6,
      lentejas: 4,
    });
  });
});

describe("decodeWeekMenu", () => {
  it("reads a stored menu and drops what doesn't fit", () => {
    const slots = emptySlots();
    slots[2] = { slug: "pollo", locked: true };
    const menu = decodeWeekMenu(
      JSON.stringify({
        tags: ["cena", 3],
        triedOnly: false,
        people: 99,
        slots,
      }),
    );
    expect(menu.tags).toEqual(["cena"]);
    expect(menu.triedOnly).toBe(false);
    expect(menu.people).toBe(50);
    expect(menu.slots[2]).toEqual({ slug: "pollo", locked: true });
  });

  it("starts fresh from anything unreadable", () => {
    for (const raw of ["", "nope", "[]", JSON.stringify({ slots: [1, 2] })]) {
      const menu = decodeWeekMenu(raw);
      expect(menu.tags).toEqual(["principal"]);
      expect(menu.slots).toHaveLength(SLOT_COUNT);
    }
  });
});
