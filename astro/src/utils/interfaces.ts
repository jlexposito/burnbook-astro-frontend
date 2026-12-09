import { type Accessor, type Setter } from "solid-js";

export type Ingredient = {
  name: string;
  prefix: string;
};

export type RecipeIngredient = {
  quantity?: string;
  optional?: boolean;
  unit: string;
  ingredient: Ingredient;
};

/**
 * What a new-recipe form starts from when it isn't editing a saved recipe:
 * the recipe imported from a link (shaped like a content entry, so the form
 * reads both the same way).
 */
export type RecipeDraft = {
  data: {
    title: string;
    cooking_time: number;
    servings: number;
    status?: string;
    tags: string[];
    references: string[];
    ingredients: RecipeIngredient[];
  };
  body: string;
};

export type Recipe = {
  id: number;
  title: string;
  ingredients: Array<RecipeIngredient>;
  servings: number;
  image: string;
  cooking_time: number;
  references: Array<string>;
  tags: Array<string>;
};

// What the home page's recipe list needs per recipe (see recipesAdapter.ts).
// Kept small on purpose: every field is serialized into the page's HTML.
export type RecipeSummary = {
  slug: string;
  title: string;
  status?: string;
  image: string;
  cooking_time: number;
  /** What the recipe is written for (the planner starts from it) */
  servings: number;
  tags: string[];
  /** Names of the ingredients that are not optional, lowercase */
  ingredients: string[];
};

export type Tag = {
  id: number;
  name: string;
  highlighted: boolean;
};

export type ImageSources = {
  src: string;
  srcSet: string;
  sizes: string;
  type: string;
};

export type Unit = {
  name: string;
};

export type Option = {
  name: string;
  label?: string;
};

export type ComboboxOption = {
  label: string;
  value: string;
  disabled: boolean;
  new?: boolean;
  element?: Ingredient | Unit;
};

export type referenceFormValue = {
  id: string;
  value: Accessor<string>;
  setValue: Setter<string>;
};

export type recipeIngredientFormValue = {
  id: string;
  ingredient: RecipeIngredient;
};

export type LoginResult = {
  data?: Tokens | null;
  success: boolean;
  message: string;
};

export interface SelectValueChangeCallback<T> {
  (item: T);
}

export type selectElementType = Unit | Ingredient | Tag;
export type selectOptionType = ComboboxOption[];
export type formValues = recipeIngredientFormValue | referenceFormValue;
export type Tokens = {
  refresh: string;
  access: string;
};
