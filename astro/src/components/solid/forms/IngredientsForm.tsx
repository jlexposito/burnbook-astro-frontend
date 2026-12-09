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
import {
  getIngredientOptions,
  getUnitOptions,
  parseIngredients,
} from "@utils/api";
import type { ParsedIngredient } from "@utils/api";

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

  // Paste box: Gemini (through the backend) turns pasted lines into rows
  let rowsElement: HTMLDivElement | undefined;
  const [pasteText, setPasteText] = createSignal("");
  const [pasteState, setPasteState] = createSignal<
    "idle" | "parsing" | "done" | "failed"
  >("idle");
  const [pasteMessage, setPasteMessage] = createSignal("");

  // A row the user hasn't filled in: replaced by the pasted rows
  const isBlankRow = (row: formValues): boolean => {
    if ("ingredient" in row && row.ingredient) return false;
    const name = rowsElement?.querySelector<HTMLInputElement>(
      `[data-row="${row.id}"] input[name="ingredient_name[]"]`,
    );
    return !name?.value;
  };

  const parseErrorMessage = (status: number): string => {
    if (status === 401)
      return "Tu sesión ha caducado. Inicia sesión en otra pestaña y vuelve a intentarlo.";
    if (status === 429)
      return "Has rellenado demasiadas veces seguidas. Espera un rato o añádelos a mano.";
    if (status === 503)
      return "Gemini no está disponible ahora mismo (cuota agotada o saturado). Prueba más tarde.";
    return "No se han podido leer los ingredientes. Prueba otra vez o añádelos a mano.";
  };

  const fillFromPaste: JSX.EventHandler<HTMLButtonElement, MouseEvent> = async (
    e,
  ): Promise<void> => {
    e.preventDefault();
    const text = pasteText().trim();
    if (!text) return;
    const fail = (message: string) => {
      setPasteMessage(message);
      setPasteState("failed");
    };

    setPasteState("parsing");
    let result: { status: number; data: unknown };
    try {
      result = await parseIngredients(text);
    } catch (error) {
      console.error("Parsing the ingredients failed", error);
      fail("No se ha podido conectar con el servidor. Inténtalo de nuevo.");
      return;
    }
    if (result.status !== 200) {
      fail(parseErrorMessage(result.status));
      return;
    }
    const rows =
      (result.data as { ingredients?: ParsedIngredient[] })?.ingredients ?? [];
    if (rows.length === 0) {
      fail("No se ha encontrado ningún ingrediente en el texto.");
      return;
    }

    const pasted = rows.map((row) =>
      ingredientFormElement({
        quantity: row.quantity,
        unit: row.unit,
        optional: row.optional,
        ingredient: { name: row.name, prefix: row.prefix },
      }),
    );
    setIngredients([
      ...ingredients().filter((row) => !isBlankRow(row)),
      ...pasted,
    ]);
    setPasteText("");
    setPasteMessage(
      `${rows.length === 1 ? "Añadido 1 ingrediente" : `Añadidos ${rows.length} ingredientes`}. Revísalos antes de guardar.`,
    );
    setPasteState("done");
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
        <div ref={rowsElement}>
          <For each={ingredients()}>
            {(ingredient) => (
              <>
                <>
                  <div
                    data-row={ingredient.id}
                    class="flex items-center border-b-2 border-dashed border-secondary-dark/50 py-3 md:items-end"
                  >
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
              class="m-0! btn btn-accent"
              onClick={addNewRecipeIngredient}
            >
              Añadir ingrediente +
            </button>
          </div>
        </div>
        <details class="my-4">
          <summary class="cursor-pointer font-bold">Pegar ingredientes</summary>
          <div class="mt-2">
            <label for="ingredient-paste" class="block text-sm">
              Pega la lista de ingredientes, uno por línea. Se añadirán como
              filas para que las revises antes de guardar.
            </label>
            {/* No name: the pasted text is not part of the recipe */}
            <textarea
              id="ingredient-paste"
              class="mt-1 w-full px-3"
              rows={6}
              placeholder={
                "2 dientes de ajo picados\n200 g de harina\nsal al gusto"
              }
              value={pasteText()}
              onInput={(e) => setPasteText(e.currentTarget.value)}
            />
            <button
              type="button"
              class="btn mt-2 btn-accent"
              disabled={pasteState() === "parsing" || !pasteText().trim()}
              onClick={fillFromPaste}
            >
              {pasteState() === "parsing" ? "Leyendo…" : "Rellenar"}
            </button>
            <div role="status" aria-live="polite">
              <Show when={pasteState() === "done"}>
                <p class="mt-2 text-green-800">{pasteMessage()}</p>
              </Show>
              <Show when={pasteState() === "failed"}>
                <p class="errors mt-2">{pasteMessage()}</p>
              </Show>
            </div>
          </div>
        </details>
      </Show>
    </div>
  );
}
