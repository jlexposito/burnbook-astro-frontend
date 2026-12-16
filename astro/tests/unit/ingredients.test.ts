import { describe, expect, it } from "vitest";

import {
  getIngredientText,
  ingredientName,
  pluralize,
  pluralWord,
  scaleIngredientQuantity,
  scaleQuantity,
  splitPrefix,
} from "@utils/ingredients";

const ingredient = (name: string, prefix = "") => ({ name, prefix });

describe("getIngredientText", () => {
  it("translates units", () => {
    expect(
      getIngredientText({
        quantity: "2",
        unit: "tablespoon",
        ingredient: ingredient("Aceite de oliva"),
      }),
    ).toBe("2 cucharadas de aceite de oliva");
    expect(
      getIngredientText({
        quantity: "1/2",
        unit: "cup",
        ingredient: ingredient("harina"),
      }),
    ).toBe("1/2 taza de harina");
  });

  it("writes spoons and cups in the singular for one or less", () => {
    const spoon = (quantity: string, unit = "tablespoon") =>
      getIngredientText({ quantity, unit, ingredient: ingredient("sal") });
    expect(spoon("1")).toBe("1 cucharada de sal");
    expect(spoon("1 1/2")).toBe("1 1/2 cucharadas de sal");
    expect(spoon("1-2", "teaspoon")).toBe("1-2 cucharaditas de sal");
    expect(spoon("0.25", "cup")).toBe("0.25 taza de sal");
    // A text quantity can't say how many
    expect(spoon("unas", "cup")).toBe("unas taza(s) de sal");
  });

  it("keeps units it doesn't know", () => {
    expect(
      getIngredientText({
        quantity: "200",
        unit: "ml",
        ingredient: ingredient("leche"),
      }),
    ).toBe("200 ml leche");
  });

  it("drops the unit for counted items, and the quantity when it is one", () => {
    expect(
      getIngredientText({
        quantity: "3",
        unit: "unit",
        ingredient: ingredient("Huevos"),
      }),
    ).toBe("3 huevos");
    expect(
      getIngredientText({
        quantity: "1",
        unit: "unit",
        ingredient: ingredient("cebolla"),
      }),
    ).toBe("cebolla");
  });

  it("writes 'al gusto' for that unit and when the unit is missing", () => {
    expect(
      getIngredientText({
        quantity: "0",
        unit: "al_gusto",
        ingredient: ingredient("Sal"),
      }),
    ).toBe("sal al gusto");
    expect(
      getIngredientText({ unit: "", ingredient: ingredient("pimienta") }),
    ).toBe("pimienta al gusto");
  });

  it("marks optional ingredients", () => {
    expect(
      getIngredientText({
        quantity: "50",
        unit: "gr",
        optional: true,
        ingredient: ingredient("Nueces"),
      }),
    ).toBe("(opcional) 50 gr nueces");
    expect(
      getIngredientText({
        quantity: "0",
        unit: "al_gusto",
        optional: true,
        ingredient: ingredient("Cilantro"),
      }),
    ).toBe("(opcional) cilantro al gusto");
  });

  it("puts the prefix before the name, lowercase", () => {
    expect(
      getIngredientText({
        quantity: "2",
        unit: "unit",
        ingredient: ingredient("ajo", "Dientes de "),
      }),
    ).toBe("2 dientes de ajo");
  });

  it("puts details after the name", () => {
    expect(
      getIngredientText({
        quantity: "1",
        unit: "unit",
        ingredient: ingredient("Cebolla", "picada"),
      }),
    ).toBe("cebolla picada");
    expect(
      getIngredientText({
        quantity: "2",
        unit: "unit",
        ingredient: ingredient("ajo", "dientes de, picados"),
      }),
    ).toBe("2 dientes de ajo picados");
  });
});

describe("plurals", () => {
  it("pluralizes Spanish words", () => {
    const cases: [string, string][] = [
      ["cebolla", "cebollas"],
      ["tomate", "tomates"],
      ["nuez", "nueces"],
      ["limón", "limones"],
      ["calabacín", "calabacines"],
      ["pan", "panes"],
      ["papel", "papeles"],
      ["huevos", "huevos"], // already plural
      ["cherry", "cherry"],
    ];
    for (const [word, plural] of cases) expect(pluralWord(word)).toBe(plural);
  });

  it("pluralizes the noun and the adjectives that agree with it", () => {
    expect(pluralize("pimiento rojo")).toBe("pimientos rojos");
    expect(pluralize("cebolla blanca")).toBe("cebollas blancas");
    expect(pluralize("hoja de laurel")).toBe("hojas de laurel");
    expect(pluralize("tomate cherry")).toBe("tomates cherry");
    expect(pluralize("chile ojo de pájaro")).toBe("chiles ojo de pájaro");
    expect(pluralize("cebolla encurtida")).toBe("cebollas encurtidas");
    // Foreign or already plural: left alone
    expect(pluralize("pak choi")).toBe("pak choi");
    expect(pluralize("nori sheet")).toBe("nori sheet");
    expect(pluralize("surimi sticks")).toBe("surimi sticks");
  });

  it("writes the plural when a line counts more than one unit", () => {
    const text = (quantity: string, name: string, prefix = "", unit = "unit") =>
      getIngredientText({
        quantity,
        unit,
        ingredient: ingredient(name, prefix),
      });
    expect(text("2", "cebolla")).toBe("2 cebollas");
    expect(text("1 1/2", "cebolla")).toBe("1 1/2 cebollas");
    expect(text("2-3", "pimiento rojo", "grande")).toBe(
      "2-3 pimientos rojos grande",
    );
    expect(text("1", "cebolla")).toBe("cebolla");
    expect(text("1/2", "cebolla")).toBe("1/2 cebolla");
    // Only exactly one hides the quantity
    expect(text("1-2", "limón")).toBe("1-2 limones");
    // The measure is what's counted
    expect(text("2", "ajo", "dientes de")).toBe("2 dientes de ajo");
    // Other units count the unit, not the ingredient
    expect(text("2", "cebolla", "", "tablespoon")).toBe(
      "2 cucharadas de cebolla",
    );
  });
});

describe("splitPrefix", () => {
  it("puts measures ending in 'de' before the name and the rest after", () => {
    expect(splitPrefix("dientes de")).toEqual({
      before: "dientes de",
      after: "",
    });
    expect(splitPrefix("zumo de medio")).toEqual({
      before: "zumo de medio",
      after: "",
    });
    expect(splitPrefix("Parte blanca de la")).toEqual({
      before: "Parte blanca de la",
      after: "",
    });
    expect(splitPrefix("virgen extra")).toEqual({
      before: "",
      after: "virgen extra",
    });
    expect(splitPrefix(" dientes de,  picados ")).toEqual({
      before: "dientes de",
      after: "picados",
    });
    expect(splitPrefix("mediana, roja")).toEqual({
      before: "",
      after: "mediana, roja",
    });
    expect(splitPrefix("de garbanzo")).toEqual({
      before: "",
      after: "de garbanzo",
    });
    expect(splitPrefix("")).toEqual({ before: "", after: "" });
  });

  it("names the ingredient with its prefix around it", () => {
    expect(
      ingredientName({ name: "aceite de oliva", prefix: "virgen extra" }),
    ).toBe("aceite de oliva virgen extra");
    expect(ingredientName({ name: "Limón", prefix: "zumo de" })).toBe(
      "zumo de limón",
    );
    expect(ingredientName({ name: "sal", prefix: "" })).toBe("sal");
  });
});

describe("scaleQuantity", () => {
  it("leaves everything as is at the original servings", () => {
    expect(scaleQuantity("0.5-2", 1)).toBe("0.5-2");
    expect(scaleQuantity("al gusto", 1)).toBe("al gusto");
  });

  it("scales plain numbers and decimals", () => {
    expect(scaleQuantity("200", 1.5)).toBe("300");
    expect(scaleQuantity("2", 0.5)).toBe("1");
    expect(scaleQuantity("0.5", 1.5)).toBe("0.75");
    expect(scaleQuantity("3", 1 / 3)).toBe("1");
    expect(scaleQuantity("1465", 0.5)).toBe("733");
    expect(scaleQuantity("0,5", 2)).toBe("1");
  });

  it("keeps fractions as fractions a cook can measure", () => {
    expect(scaleQuantity("1/4", 2)).toBe("1/2");
    expect(scaleQuantity("1/2", 1.5)).toBe("3/4");
    expect(scaleQuantity("1 1/2", 2)).toBe("3");
    expect(scaleQuantity("3/4", 2)).toBe("1 1/2");
    expect(scaleQuantity("1/4", 0.25)).toBe("1/8");
  });

  it("keeps fraction characters", () => {
    expect(scaleQuantity("½", 1.5)).toBe("¾");
    expect(scaleQuantity("1 ½", 2)).toBe("3");
    expect(scaleQuantity("⅓", 2)).toBe("⅔");
    expect(scaleQuantity("¼", 6)).toBe("1½");
  });

  it("scales both ends of a range", () => {
    expect(scaleQuantity("6-8", 1.5)).toBe("9-12");
    expect(scaleQuantity("3/4 - 1", 2)).toBe("1 1/2 - 2");
    expect(scaleQuantity("0.5-2", 2)).toBe("1-4");
    expect(scaleQuantity("3/4 - 1", 0.5)).toBe("1/3 - 1/2");
  });

  it("reads 2-1/2 as two and a half", () => {
    expect(scaleQuantity("2-1/2", 2)).toBe("5");
  });

  it("leaves text quantities alone", () => {
    for (const q of ["al gusto", "un puñado", "2% del peso total", "c/n"])
      expect(scaleQuantity(q, 2)).toBe(q);
  });
});

describe("scaleIngredientQuantity", () => {
  it("uses kitchen fractions for counted items", () => {
    expect(
      scaleIngredientQuantity({ quantity: "3", unit: "unit" }, 7 / 9),
    ).toBe("2 1/3");
    expect(
      scaleIngredientQuantity({ quantity: "2-3", unit: "unit" }, 0.5),
    ).toBe("1-1 1/2");
  });

  it("keeps the notation of other units, and text quantities", () => {
    expect(
      scaleIngredientQuantity({ quantity: "200", unit: "gr" }, 7 / 6),
    ).toBe("233");
    expect(
      scaleIngredientQuantity({ quantity: "un puñado", unit: "unit" }, 2),
    ).toBe("un puñado");
    expect(scaleIngredientQuantity({ quantity: "3", unit: "unit" }, 1)).toBe(
      "3",
    );
  });
});
