import { describe, expect, it } from "vitest";

import type { RecipeSummary } from "@utils/interfaces";
import { searchRecipes } from "@utils/recipeSearch";

const recipe = (
  slug: string,
  title: string,
  ingredients: string[] = [],
  tags: string[] = [],
): RecipeSummary => ({
  slug,
  title,
  image: "",
  cooking_time: 10,
  servings: 2,
  ingredients,
  tags,
});

const recipes = [
  recipe(
    "curry",
    "Curry de garbanzos",
    ["garbanzos", "leche de coco"],
    ["india"],
  ),
  recipe(
    "arroz",
    "Arroz con pollo",
    ["arroz", "pollo", "limón"],
    ["principal"],
  ),
  recipe("tarta", "Tarta de limón", ["limón", "huevos"], ["postre"]),
  recipe("ensalada", "Ensalada", ["garbanzos", "pepino"], ["vegano"]),
];
const slugs = (query: string) =>
  searchRecipes(recipes, query).map((r) => r.slug);

describe("searchRecipes", () => {
  it("returns everything for an empty query", () => {
    expect(slugs("  ")).toEqual(["curry", "arroz", "tarta", "ensalada"]);
  });

  it("matches ingredients and tags, title matches first", () => {
    expect(slugs("garbanzos")).toEqual(["curry", "ensalada"]);
    expect(slugs("limon")).toEqual(["tarta", "arroz"]);
    expect(slugs("vegano")).toEqual(["ensalada"]);
  });

  it("ignores accents and case", () => {
    expect(slugs("LIMÓN")).toEqual(["tarta", "arroz"]);
  });

  it("needs every word, each anywhere", () => {
    expect(slugs("arroz limon")).toEqual(["arroz"]);
    expect(slugs("garbanzos pepino")).toEqual(["ensalada"]);
    expect(slugs("garbanzos postre")).toEqual([]);
  });
});
