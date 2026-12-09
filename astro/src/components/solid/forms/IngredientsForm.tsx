import {
  createMemo,
  createResource,
  createSignal,
  createUniqueId,
  For,
  Show,
} from "solid-js";

import type { Accessor, JSX, ResourceReturn } from "solid-js";

// Utils
import {
  createSelectOptions,
  removeElement,
} from "@solidcomponents/formComponents/utils";
import type {
  RecipeIngredient,
  recipeIngredientFormValue,
  Ingredient,
  Unit,
  ComboboxOption,
  formValues,
} from "@utils/interfaces";
import { getIngredientOptions, getUnitOptions } from "@utils/api";

// Components
import RecipeIngredientForm from "@solidcomponents/formComponents/RecipeIngredientForm";
import type { CollectionEntry } from "astro:content";

export default function IngredientsForm(props: {
  recipe?: CollectionEntry<"recipes">;
}) {
  // The recipe the form starts from, read once: after that the inputs hold the state
  // eslint-disable-next-line solid/reactivity
  const recipe = props.recipe;

  // units
  const [unitOptions]: ResourceReturn<Unit[]> = createResource(getUnitOptions);
  const selectOptionsUnits: Accessor<ComboboxOption[]> = createMemo(() =>
    createSelectOptions(unitOptions),
  );

  const ingredientFormElement = (
    ingredientData?: RecipeIngredient,
  ): recipeIngredientFormValue => {
    if (Number(ingredientData?.quantity) < 0) ingredientData.quantity = "0";
    return {
      id: createUniqueId(),
      ingredient: ingredientData,
    };
  };

  // Ingredients
  const [existingIngredients]: ResourceReturn<Ingredient[]> =
    createResource(getIngredientOptions);
  let numberOfInitialIngredients: number = 1;
  const initialIngredients: formValues[] = [];

  // Add recipe ingredients
  const recipeIngredients: RecipeIngredient[] = recipe?.data?.ingredients;
  if (recipeIngredients) {
    numberOfInitialIngredients = 0;
    // add ingredient form
    for (let i = 0; i < recipeIngredients.length; i++) {
      initialIngredients.push(ingredientFormElement(recipeIngredients[i]));
    }
  }

  // Add blank ingredients
  for (let i = 0; i < numberOfInitialIngredients; i++) {
    initialIngredients.push(ingredientFormElement());
  }

  const [ingredients, setIngredients] =
    createSignal<formValues[]>(initialIngredients);

  const newRecipeForm = (ingredient?: Ingredient): void => {
    let newIngredient: recipeIngredientFormValue = ingredientFormElement();
    if (typeof ingredient !== "undefined") {
      // hack, we dont specify quantity to avoid showing
      const ingredientData = {
        unit: "",
        ingredient: {
          ...ingredient,
        },
      };
      newIngredient = ingredientFormElement(ingredientData);
    }
    setIngredients([...ingredients(), newIngredient]);
  };

  const addNewRecipeIngredient: JSX.EventHandler<
    HTMLButtonElement,
    MouseEvent
  > = (e): void => {
    e.preventDefault();
    newRecipeForm();
  };

  return (
    <div>
      <Show
        when={!existingIngredients.loading && !unitOptions.loading}
        fallback={
          <>
            <p class="py-12 text-center">Cargando opciones…</p>
          </>
        }
      >
        <div>
          <For each={ingredients()}>
            {(ingredient) => (
              <>
                <>
                  <div class="flex items-center border-b-2 border-dashed border-secondary-dark/50 py-3 md:items-end">
                    <div class="grow">
                      <RecipeIngredientForm
                        id={ingredient.id}
                        unitOptions={selectOptionsUnits()}
                        ingredientOptions={existingIngredients()}
                        ingredientData={
                          "ingredient" in ingredient
                            ? ingredient?.ingredient
                            : null
                        }
                      />
                    </div>
                    <div class="ml-2 flex grow-0">
                      <button
                        class="btn mb-0! px-2! py-3! md:mb-2!"
                        disabled={ingredients().length < 2}
                        onClick={(e) => {
                          e.preventDefault();
                          removeElement(
                            ingredient.id,
                            ingredients,
                            setIngredients,
                          );
                        }}
                      >
                        ❌
                      </button>
                    </div>
                  </div>
                </>
              </>
            )}
          </For>
        </div>
        <div class="my-4 flex items-end gap-4">
          <div class="flex-none">
            <button
              class="btn btn-accent"
              style={{ margin: "0" }}
              onClick={addNewRecipeIngredient}
            >
              Añadir ingrediente +
            </button>
          </div>
        </div>
      </Show>
    </div>
  );
}
