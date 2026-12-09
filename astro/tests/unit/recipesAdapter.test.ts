import type { CollectionEntry } from "astro:content";
import { describe, expect, it } from "vitest";

import { adaptRecipes } from "@utils/recipesAdapter";

type RecipeData = CollectionEntry<"recipes">["data"];

const entry = (data: Partial<RecipeData>) =>
  ({
    id: "tom-kha",
    collection: "recipes",
    data: {
      id: 1,
      title: "Tom kha",
      cooking_time: 30,
      servings: 2,
      created: "2024-01-01",
      updated: "2024-01-02",
      references: [],
      tags: ["tailandesa"],
      image: "/media/tom_kha.jpg",
      ingredients: [
        {
          id: 1,
          optional: false,
          quantity: "400",
          unit: "ml",
          ingredient: { name: "Leche de Coco", prefix: "" },
        },
      ],
      ...data,
    },
  }) as CollectionEntry<"recipes">;

describe("adaptRecipes", () => {
  it("keeps only what the recipe list needs", () => {
    expect(adaptRecipes([entry({ status: "Tried" })])).toEqual([
      {
        slug: "tom-kha",
        title: "Tom kha",
        status: "Tried",
        image: "/media/tom_kha.jpg",
        cooking_time: 30,
        servings: 2,
        tags: ["tailandesa"],
        ingredients: ["leche de coco"],
      },
    ]);
  });

  it("lists only the ingredients that are not optional", () => {
    const [summary] = adaptRecipes([
      entry({
        ingredients: [
          {
            id: 1,
            optional: false,
            quantity: "400",
            unit: "ml",
            ingredient: { name: "Leche de coco", prefix: "" },
          },
          {
            id: 2,
            optional: true,
            quantity: "1",
            unit: "unit",
            ingredient: { name: "Cilantro", prefix: "" },
          },
        ],
      }),
    ]);
    expect(summary.ingredients).toEqual(["leche de coco"]);
  });

  it("leaves out a missing status and turns a missing image into ''", () => {
    const [summary] = adaptRecipes([entry({ image: null })]);
    expect(summary).not.toHaveProperty("status");
    expect(summary.image).toBe("");
  });
});
