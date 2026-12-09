import { describe, expect, it } from "vitest";

import { getIngredientText } from "@utils/ingredients";

const ingredient = (name: string, prefix = "") => ({ name, prefix });

describe("getIngredientText", () => {
  it("translates units", () => {
    expect(
      getIngredientText({
        quantity: "2",
        unit: "tablespoon",
        ingredient: ingredient("Aceite de oliva"),
      }),
    ).toBe("2 cucharada(s) de aceite de oliva");
    expect(
      getIngredientText({
        quantity: "1/2",
        unit: "cup",
        ingredient: ingredient("harina"),
      }),
    ).toBe("1/2 taza(s) de harina");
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
});
