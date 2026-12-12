import { describe, expect, it } from "vitest";

import {
  formatGrams,
  formatKcal,
  formatKj,
  kcalToKj,
  nutritionBreakdown,
} from "@utils/nutrition";

// Tortilla de patatas, as the API gives it
const tortilla = {
  kcal_100g: 164,
  protein_100g: 5,
  carbs_100g: 12.8,
  fat_100g: 10,
  fiber_100g: 1.5,
};

const bars = (recipe: Parameters<typeof nutritionBreakdown>[0]) =>
  nutritionBreakdown(recipe)!.rows.map((row) => [row.bar, row.fiber?.bar]);

describe("nutritionBreakdown", () => {
  it("gives the carbs row the fiber, carbs plus fiber filling the scale", () => {
    expect(nutritionBreakdown(tortilla)).toEqual({
      kcal: 164,
      rows: [
        { key: "protein", label: "Proteínas", grams: 5, bar: 35 },
        {
          key: "carbs",
          label: "Hidratos de carbono",
          grams: 12.8,
          bar: 90,
          fiber: { grams: 1.5, bar: 10 },
        },
        { key: "fat", label: "Grasas", grams: 10, bar: 70 },
      ],
    });
  });

  it("scales to fat or protein when they are the longest", () => {
    expect(bars({ ...tortilla, fat_100g: 50 })).toEqual([
      [10, undefined],
      [26, 3],
      [100, undefined],
    ]);
  });

  it("never runs the carbs row past the scale", () => {
    // 0.2 g of fiber rounds to nothing next to 99.6 g: still a sliver
    const [, carbs] = bars({
      ...tortilla,
      protein_100g: 0,
      carbs_100g: 99.6,
      fat_100g: 0,
      fiber_100g: 0.2,
    });
    expect(carbs).toEqual([99, 1]);
  });

  it("works without fiber, and draws nothing for zero", () => {
    const rows = nutritionBreakdown({
      ...tortilla,
      protein_100g: 0,
      fiber_100g: null,
    })!.rows;
    expect(rows[1].fiber).toBeUndefined();
    expect(rows.map((row) => row.bar)).toEqual([0, 100, 78]);
    expect(bars({ ...tortilla, fiber_100g: 0 })[1]).toEqual([100, 0]);
  });

  it("draws no bars when everything is zero", () => {
    const water = { kcal_100g: 0, protein_100g: 0, carbs_100g: 0, fat_100g: 0 };
    expect(bars(water)).toEqual([
      [0, undefined],
      [0, undefined],
      [0, undefined],
    ]);
  });

  it("is null without kcal or a macronutrient", () => {
    expect(nutritionBreakdown({})).toBeNull();
    expect(nutritionBreakdown({ ...tortilla, kcal_100g: null })).toBeNull();
    expect(nutritionBreakdown({ ...tortilla, fat_100g: undefined })).toBeNull();
  });
});

describe("formatting", () => {
  it("writes numbers the Spanish way", () => {
    expect(formatGrams(12.8)).toBe("12,8 g");
    expect(formatGrams(5)).toBe("5 g");
    expect(formatKcal(163.6)).toBe("164");
  });

  it("converts kcal to kJ as on EU labels", () => {
    expect(kcalToKj(1)).toBe(4.184);
    expect(formatKj(164)).toBe("686");
    expect(formatKj(1000)).toBe("4184");
  });
});
