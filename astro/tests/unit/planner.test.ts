import { describe, expect, it } from "vitest";

import type { RecipeIngredient } from "@utils/interfaces";
import {
  clampServings,
  decodeChecked,
  decodePlan,
  groupIngredients,
  measureLabel,
  planRecipes,
  roundToBuy,
  recipeLines,
  shoppingListText,
  telegramListUrl,
  type PlannerRecipe,
} from "@utils/planner";

const line = (
  name: string,
  quantity: string,
  unit: string,
  extra: Partial<RecipeIngredient> & { prefix?: string } = {},
): RecipeIngredient => ({
  quantity,
  unit,
  optional: extra.optional ?? false,
  ingredient: { name, prefix: extra.prefix ?? "" },
});

const tomKha: PlannerRecipe = {
  slug: "tom-kha",
  title: "Tom Kha",
  servings: 2,
  ingredients: [
    line("Sal", "1", "teaspoon"),
    line("leche de coco", "400", "ml"),
    line("ajo", "4", "unit", { prefix: "diente de" }),
    line("cilantro", "un puñado", "unit", { optional: true }),
  ],
};

const curry: PlannerRecipe = {
  slug: "curry",
  title: "Curry",
  servings: 4,
  ingredients: [
    line("sal", "1/2", "teaspoon"),
    line("Leche de coco", "1", "l"),
    line("ajo", "1", "unit", { prefix: "picado" }),
    line("cilantro", "", "al_gusto"),
    line("limón", "1", "unit", { optional: true }),
  ],
};

describe("clampServings", () => {
  it("keeps servings between 1 and 50, whole", () => {
    expect(clampServings(0)).toBe(1);
    expect(clampServings(3.4)).toBe(3);
    expect(clampServings(99)).toBe(50);
    expect(clampServings(NaN)).toBe(1);
  });
});

describe("decodePlan / decodeChecked", () => {
  it("keeps what has the right shape", () => {
    expect(decodePlan('{"tom-kha":4,"curry":2}')).toEqual({
      "tom-kha": 4,
      curry: 2,
    });
    expect(decodeChecked('["sal","ajo"]')).toEqual(["sal", "ajo"]);
  });

  it("drops anything else instead of failing", () => {
    expect(decodePlan('{"a":"<img>","b":null,"c":3}')).toEqual({ c: 3 });
    for (const raw of ["{oops", '"text"', "[1,2]", "null", "7"]) {
      expect(decodePlan(raw)).toEqual({});
    }
    expect(decodeChecked('["sal",1,{"a":1}]')).toEqual(["sal"]);
    for (const raw of ["[", '{"a":1}', '"sal"', "null"]) {
      expect(decodeChecked(raw)).toEqual([]);
    }
  });
});

describe("planRecipes", () => {
  it("keeps the plan order and skips recipes that no longer exist", () => {
    const planned = planRecipes({ curry: 2, gone: 3, "tom-kha": 4 }, [
      tomKha,
      curry,
    ]);
    expect(planned.map((p) => [p.recipe.slug, p.servings])).toEqual([
      ["curry", 2],
      ["tom-kha", 4],
    ]);
  });
});

describe("recipeLines", () => {
  it("scales the quantities and marks the optional lines", () => {
    expect(recipeLines(tomKha, 4)).toEqual([
      { text: "2 cucharaditas de sal", optional: false },
      { text: "800 ml leche de coco", optional: false },
      { text: "8 diente de ajo", optional: false },
      { text: "un puñado cilantro", optional: true },
    ]);
  });
});

describe("groupIngredients", () => {
  const groups = groupIngredients([
    { recipe: tomKha, servings: 4 }, // double
    { recipe: curry, servings: 4 }, // as written
  ]);
  const group = (key: string) => groups.find((g) => g.key === key)!;

  it("groups by name, ignoring case, accents and the prefix", () => {
    expect(groups.map((g) => g.key)).toEqual([
      "ajo",
      "cilantro",
      "leche de coco",
      "limon",
      "sal",
    ]);
    expect(group("sal").sources.map((s) => s.title)).toEqual([
      "Tom Kha",
      "Curry",
    ]);
  });

  it("adds up quantities with the same unit, in fractions when written so", () => {
    expect(group("sal").total).toEqual(["2 1/2 cucharaditas"]);
  });

  it("adds kilos and litres to grams and millilitres, shown big from 1000", () => {
    expect(group("leche de coco").total).toEqual(["1.8 l"]);
  });

  it("shows measures without the joining 'de' or a leading 'un'/'una'", () => {
    expect(measureLabel("dientes de")).toBe("dientes");
    expect(measureLabel("Una pizca de")).toBe("pizca");
    expect(measureLabel("un chorrito de")).toBe("chorrito");
    expect(measureLabel("parte blanca de la")).toBe("parte blanca");
    expect(measureLabel("zumo de medio")).toBe("zumo de medio");
  });

  it("keeps different measures apart, but not details", () => {
    expect(group("ajo").total).toEqual(["8 diente", "1"]);
    const extra: PlannerRecipe = {
      slug: "extra",
      title: "Extra",
      servings: 4,
      ingredients: [line("ajo", "2", "unit")],
    };
    const ajo = groupIngredients([
      { recipe: curry, servings: 4 },
      { recipe: extra, servings: 4 },
    ]).find((g) => g.key === "ajo")!;
    // "1 ajo picado" + "2 ajo": 3 to buy
    expect(ajo.total).toEqual(["3"]);
    expect(ajo.sources.map((s) => s.text)).toEqual(["ajo picado", "2 ajos"]);
  });

  it("keeps text quantities and 'al gusto' as they are", () => {
    expect(group("cilantro").total).toEqual(["al gusto"]);
    expect(group("cilantro").optionalTotal).toEqual(["un puñado"]);
  });

  it("puts the measure before a text quantity, without a unit", () => {
    const [lima] = groupIngredients([
      {
        recipe: {
          ...curry,
          ingredients: [
            line("lima", "al gusto", "unit", { prefix: "gajos de" }),
            line("lima", "Al gusto", "unit", { prefix: "gajos de" }),
          ],
        },
        servings: 4,
      },
    ]);
    expect(lima.total).toEqual(["gajos al gusto"]);
    const [agua] = groupIngredients([
      {
        recipe: {
          ...curry,
          ingredients: [line("agua", "cantidad necesaria", "ml")],
        },
        servings: 4,
      },
    ]);
    expect(agua.total).toEqual(["cantidad necesaria"]);
  });

  it("rounds grams and millilitres up to an amount to buy", () => {
    expect(roundToBuy(7.5)).toBe(7.5);
    expect(roundToBuy(30)).toBe(30);
    expect(roundToBuy(123)).toBe(125);
    expect(roundToBuy(250)).toBe(250);
    expect(roundToBuy(333)).toBe(340);
    expect(roundToBuy(1000)).toBe(1000);
    expect(roundToBuy(1640)).toBe(1700);
    expect(roundToBuy(2930)).toBe(3000);
    const [pina] = groupIngredients([
      {
        recipe: { ...curry, ingredients: [line("piña", "1.465", "kg")] },
        servings: 8,
      },
    ]);
    expect(pina.total).toEqual(["3 kg"]);
  });

  it("totals the optional lines apart, and says which recipe they are for", () => {
    expect(group("limon").total).toEqual([]);
    expect(group("limon").optionalTotal).toEqual(["1"]);
    expect(group("limon").sources).toEqual([
      { slug: "curry", title: "Curry", text: "limón", optional: true },
    ]);
  });

  it("rounds counted items up to whole ones, in the total only", () => {
    const mango: PlannerRecipe = {
      slug: "salsa",
      title: "Salsa",
      servings: 6,
      ingredients: [line("mango", "2", "unit"), line("agua", "60", "ml")],
    };
    expect(recipeLines(mango, 7)).toEqual([
      { text: "2 1/3 mangos", optional: false },
      { text: "70 ml agua", optional: false },
    ]);
    const [, mangoGroup] = groupIngredients([{ recipe: mango, servings: 7 }]);
    expect(mangoGroup.total).toEqual(["3"]);
    expect(mangoGroup.sources[0].text).toBe("2 1/3 mangos");
  });

  it("adds spoons and cups together, in a unit that was used", () => {
    const spoons = (...lines: RecipeIngredient[]) =>
      groupIngredients([
        {
          recipe: { ...tomKha, servings: 1, ingredients: lines },
          servings: 1,
        },
      ])[0].total;
    // 1 cucharada + 3 cucharaditas = 2 cucharadas
    expect(
      spoons(line("sal", "1", "tablespoon"), line("sal", "3", "teaspoon")),
    ).toEqual(["2 cucharadas"]);
    // 1/4 taza + 4 cucharadas = 1/2 taza
    expect(
      spoons(line("azúcar", "1/4", "cup"), line("azúcar", "4", "tablespoon")),
    ).toEqual(["1/2 taza"]);
    // 1 cucharada + 1 cucharadita: not whole quarters of a cucharada
    expect(
      spoons(line("sal", "1", "tablespoon"), line("sal", "1", "teaspoon")),
    ).toEqual(["4 cucharaditas"]);
    // One unit only: shown in it, as before
    expect(spoons(line("sal", "1/2", "teaspoon"))).toEqual(["1/2 cucharadita"]);
  });

  it("adds ranges as ranges", () => {
    const [eggs] = groupIngredients([
      {
        recipe: { ...curry, ingredients: [line("huevos", "2-3", "unit")] },
        servings: 4,
      },
      {
        recipe: { ...tomKha, ingredients: [line("huevos", "1", "unit")] },
        servings: 2,
      },
    ]);
    expect(eggs.total).toEqual(["3-4"]);
  });

  it("leaves out of the text what the cook already has", () => {
    expect(shoppingListText(groups, ["ajo", "sal", "limon"])).toBe(
      [
        "- cilantro: al gusto, opcional: un puñado",
        "- leche de coco: 1.8 l",
      ].join("\n"),
    );
  });

  it("opens Telegram with /add on the first line, then what's left", () => {
    const url = telegramListUrl(groups, ["ajo", "sal", "limon"]);
    expect(url.startsWith("tg://msg?text=")).toBe(true);
    expect(decodeURIComponent(url.slice("tg://msg?text=".length))).toBe(
      [
        "/add",
        "- cilantro: al gusto, opcional: un puñado",
        "- leche de coco: 1.8 l",
      ].join("\n"),
    );
  });

  it("writes a plain-text list", () => {
    expect(shoppingListText(groups)).toBe(
      [
        "- ajo: 8 diente + 1",
        "- cilantro: al gusto, opcional: un puñado",
        "- leche de coco: 1.8 l",
        "- limón: opcional: 1",
        "- sal: 2 1/2 cucharaditas",
      ].join("\n"),
    );
  });
});
