import type { CollectionEntry } from "astro:content";
import { describe, expect, it } from "vitest";

import { recipeDescription, recipeJsonLd, shareImageUrl } from "@utils/seo";

type RecipeData = CollectionEntry<"recipes">["data"];

const recipe = (data: Partial<RecipeData> = {}): RecipeData => ({
  id: 1,
  title: "Tom kha",
  cooking_time: 30,
  servings: 2,
  created: "2024-01-01",
  updated: "2024-01-02",
  references: ["https://example.com/tom-kha", ""],
  tags: ["tailandesa", "sopa"],
  image: "/media/tom_kha.png",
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
      optional: false,
      quantity: "1",
      unit: "unit",
      ingredient: { name: "Lima", prefix: "" },
    },
  ],
  ...data,
});

describe("recipeDescription", () => {
  it("summarises servings, time and ingredients", () => {
    expect(recipeDescription(recipe())).toBe(
      "Tom kha: 2 raciones, 30 minutos. Ingredientes: leche de coco, lima.",
    );
  });

  it("leaves out the ingredient part when there are none", () => {
    expect(recipeDescription(recipe({ ingredients: [] }))).toBe(
      "Tom kha: 2 raciones, 30 minutos.",
    );
  });

  it("cuts long descriptions at a word boundary, within 160 characters", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: i,
      optional: false,
      quantity: "1",
      unit: "unit",
      ingredient: { name: `ingrediente${i}`, prefix: "" },
    }));
    const description = recipeDescription(recipe({ ingredients: many }));
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toMatch(/ingrediente\d+…$/);
  });
});

describe("shareImageUrl", () => {
  it("gives the largest JPEG on the CDN", () => {
    expect(shareImageUrl("/media/tom_kha.png")).toBe(
      "https://burnbookcdn.fauno.nl/jpeg/width/1920/tom_kha.1920.jpeg",
    );
  });

  it("falls back to the default image", () => {
    expect(shareImageUrl(null)).toBe(
      "https://burnbookcdn.fauno.nl/jpeg/width/1920/no_image_wood.1920.jpeg",
    );
  });
});

describe("recipeJsonLd", () => {
  const body = [
    "Intro paragraph.",
    "",
    "1. Calienta la **leche de coco**.",
    "2. Añade la [lima](https://example.com/lima) y sirve.",
  ].join("\n");

  it("builds a schema.org Recipe", () => {
    const ld = recipeJsonLd(recipe(), {
      url: "https://burnbook.zh0nb.com/recipes/tom-kha/",
      body,
    });
    expect(ld).toMatchObject({
      "@type": "Recipe",
      name: "Tom kha",
      url: "https://burnbook.zh0nb.com/recipes/tom-kha/",
      totalTime: "PT30M",
      recipeYield: "2",
      recipeIngredient: ["400 ml leche de coco", "lima"],
      keywords: "tailandesa, sopa",
      isBasedOn: ["https://example.com/tom-kha"],
      recipeInstructions: [
        { "@type": "HowToStep", text: "Calienta la leche de coco." },
        { "@type": "HowToStep", text: "Añade la lima y sirve." },
      ],
    });
  });

  it("leaves out empty keywords, steps and references", () => {
    const ld = recipeJsonLd(recipe({ tags: [], references: [] }), { url: "u" });
    expect(ld).not.toHaveProperty("keywords");
    expect(ld).not.toHaveProperty("recipeInstructions");
    expect(ld).not.toHaveProperty("isBasedOn");
  });
});
