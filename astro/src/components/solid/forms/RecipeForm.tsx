import type { CollectionEntry } from "astro:content";

import {
  createMemo,
  createSignal,
  createUniqueId,
  For,
  Index,
  type JSX,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { isServer } from "solid-js/web";

// Utils
import { type RecipeDraft, type referenceFormValue } from "@utils/interfaces";
import {
  removeElement,
  createOptionsArray,
  serializeForm,
} from "@solidcomponents/formComponents/utils";

// Components
import CollapseComponent from "@solidcomponents/CollapseComponent";
import FormInput from "@solidcomponents/formComponents/FormInput";
import { TagsInput } from "@solidcomponents/formComponents/TagsInput";
import { createOptions } from "@thisbeyond/solid-select";
import { SelectInput } from "@solidcomponents/formComponents/SelectInput";

// Stores
import { saveRecipeAuthenticated } from "@utils/api";
import {
  dismissToast,
  showToast,
  showToastAfterNavigation,
} from "@utils/toasts";
import IngredientsForm from "@solidcomponents/forms/IngredientsForm";
import OptimizedImage from "@solidcomponents/OptimizedImage";
import { getOptimizedImage } from "@utils/images/getOptimizedImage";

// name is the value the API stores; label is what the form shows
const statusOptions = [
  {
    name: "Tried",
    label: "Cocinada",
  },
  {
    name: "Draft",
    label: "Borrador",
  },
  {
    name: "New",
    label: "Nueva",
  },
];

export default function RecipeForm(props: {
  action: string;
  /** The saved recipe being edited */
  recipe?: CollectionEntry<"recipes">;
  /** Values for a new recipe (an imported one), saved as a new recipe */
  draft?: RecipeDraft;
}) {
  // The recipe the form starts from, read once: after that the inputs hold the state
  // eslint-disable-next-line solid/reactivity
  const recipe = props.recipe;
  const initial: RecipeDraft | CollectionEntry<"recipes"> | undefined =
    // eslint-disable-next-line solid/reactivity
    recipe ?? props.draft;

  const noImage = import.meta.env.PUBLIC_DEFAULT_IMAGE;

  const image = (): string => {
    return recipe.data?.image ? recipe.data?.image : noImage;
  };

  const status = initial?.data?.status;
  const statusOptionsArray = createMemo(() => {
    return createOptionsArray(statusOptions);
  });

  const selectedStatusValue = createMemo(() => {
    return statusOptionsArray().find((option) => option.value === status);
  });

  const StatusesConfig = createMemo(() => {
    const optionsConfig = createOptions(statusOptionsArray(), {
      key: "label",
    });
    optionsConfig["placeholder"] = "";
    return optionsConfig;
  });

  const createNewReference = (initialValue: string) => {
    const [value, setValue] = createSignal(initialValue);
    return {
      id: createUniqueId(),
      value: value,
      setValue: setValue,
    };
  };

  // References
  const recipeReferences = initial?.data?.references;
  let numberOfInitialReferences = 2;
  const initialReferences = [];

  if (recipeReferences) {
    numberOfInitialReferences = 1;
    for (let i = 0; i < recipeReferences.length; i++) {
      initialReferences.push(createNewReference(recipeReferences[i]));
    }
  }
  for (let i = 0; i < numberOfInitialReferences; i++) {
    initialReferences.push(createNewReference(""));
  }
  const [references, setReferences] =
    createSignal<referenceFormValue[]>(initialReferences);

  const addNewReference: JSX.EventHandler<HTMLButtonElement, MouseEvent> = (
    e,
  ): void => {
    e.preventDefault();
    const newReference = createNewReference("");
    setReferences([...references(), newReference]);
  };

  if (!isServer) {
    // Catchall to avoid collapsing when pressing the "backspace"
    const input = document.getElementById("new-recipe");

    if (input) {
      // Execute a function when the user presses a key on the keyboard
      input.addEventListener("keypress", function (event) {
        if ("type" in event.target) {
          const targetType = event.target?.type;
          if (targetType === "textarea" || targetType == "submit") {
            return true;
          }
        }

        if (event.key === "Enter") {
          event.preventDefault();
        }
      });
    }
  }

  const changeReference = (id: string, value: string) => {
    const reference = references().find((t) => t.id === id);
    if (reference) {
      reference.setValue(value);
    }
  };

  // Field errors from the API, as { field: [messages] }
  const [formErrors, setFormErrors] = createSignal<Record<string, string[]>>(
    {},
  );
  const [saveState, setSaveState] = createSignal<
    "idle" | "saving" | "saved" | "expired" | "failed"
  >("idle");
  const [failureMessage, setFailureMessage] = createSignal("");
  // The last failure's toast, closed when saving again
  let errorToast: number | undefined;

  const toErrorList = (value: unknown): string[] =>
    Array.isArray(value) ? value.map(String) : [String(value)];

  const normalizeErrors = (data: unknown, status: number) => {
    const errors =
      data && typeof data === "object" && "errors" in data
        ? (data as { errors: unknown }).errors
        : null;
    if (errors && typeof errors === "object") {
      return Object.fromEntries(
        Object.entries(errors).map(([field, value]) => [
          field,
          toErrorList(value),
        ]),
      );
    }
    const text = typeof data === "string" ? data.trim().slice(0, 500) : "";
    return { general: [text || `Error ${status}`] };
  };

  const handleSubmit = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    setFormErrors({});
    setSaveState("saving");
    if (errorToast) dismissToast(errorToast);

    let result: { status: number; data: unknown };
    try {
      // Renews an expired access token and retries once if needed
      result = await saveRecipeAuthenticated(
        form.action,
        recipe ? "PUT" : "POST",
        new FormData(form),
      );
    } catch (error) {
      console.error("Saving the recipe failed", error);
      setFailureMessage(
        "No se ha podido conectar con el servidor. Inténtalo de nuevo.",
      );
      setSaveState("failed");
      errorToast = showToast(failureMessage(), "error");
      return;
    }

    if (result.status === 401) {
      // The session could not be renewed (saveRecipeAuthenticated cleared it)
      setSaveState("expired");
      return;
    }

    if (result.status < 200 || result.status >= 300) {
      setFormErrors(normalizeErrors(result.data, result.status));
      setFailureMessage(
        "No se ha podido guardar la receta: revisa los errores.",
      );
      setSaveState("failed");
      errorToast = showToast(failureMessage(), "error");
      return;
    }

    setSaveState("saved");
    // Shown now and again on the page the form goes to
    const saved =
      "Receta guardada. Los cambios aparecerán en la web en unos minutos.";
    showToast(saved);
    showToastAfterNavigation(saved);
    // The site is static: the change is published by the next CI build
    setTimeout(() => {
      window.location.replace(recipe?.id ? `/recipes/${recipe.id}/` : "/");
    }, 2000);
  };

  // Warn before leaving with unsaved changes. The snapshot is taken the first
  // time the user clicks or focuses inside the form, before any change.
  let formElement!: HTMLFormElement;
  let initialContents: string | undefined;
  const takeSnapshot = (): void => {
    initialContents ??= serializeForm(formElement);
  };
  const warnIfUnsaved = (event: BeforeUnloadEvent): void => {
    if (initialContents === undefined || saveState() === "saved") return;
    if (serializeForm(formElement) === initialContents) return;
    event.preventDefault();
    event.returnValue = ""; // older browsers need this to show the prompt
  };
  onMount(() => window.addEventListener("beforeunload", warnIfUnsaved));
  onCleanup(() => {
    if (!isServer) window.removeEventListener("beforeunload", warnIfUnsaved);
  });

  return (
    <>
      <form
        ref={formElement}
        onFocusIn={takeSnapshot}
        onPointerDown={takeSnapshot}
        id="new-recipe"
        class="space-y-4 md:space-y-6"
        method="post"
        onSubmit={handleSubmit}
        action={props.action}
      >
        <Show when={Object.keys(formErrors()).length > 0}>
          <div class="errors">
            <For each={Object.keys(formErrors())}>
              {(field) => (
                <>
                  <ul class="erro-list">
                    <For each={formErrors()[field]}>
                      {(fieldError) => (
                        <li>
                          <strong class="font-bold">{field}</strong> -{" "}
                          {fieldError}
                        </li>
                      )}
                    </For>
                  </ul>
                </>
              )}
            </For>
          </div>
        </Show>
        <div class="border-2 border-secondary-dark p-3 py-5 sm:p-5 md:space-y-3">
          <div class="flex flex-wrap gap-y-4 pb-4 md:gap-y-6 md:pb-6">
            <div class="w-full">
              <FormInput
                type="text"
                name="title"
                label="Nombre"
                autocomplete="off"
                value={initial?.data?.title}
                required={true}
              />
            </div>
            <div class="flex w-full gap-x-4">
              <div class="w-full md:w-1/3">
                <FormInput
                  type="number"
                  name="cooking_time"
                  label="Tiempo de preparación (minutos)"
                  min="0"
                  value={initial?.data?.cooking_time}
                  required={true}
                />
              </div>
              <div class="w-full md:w-1/3">
                <FormInput
                  type="number"
                  name="servings"
                  label="Raciones"
                  required={true}
                  value={initial ? initial.data?.servings : "2"}
                />
              </div>
              <div class="w-full md:w-1/3">
                <SelectInput
                  label="Estado"
                  name="status"
                  initialValue={selectedStatusValue()}
                  classes={"text-center justify-center"}
                  required={true}
                  config={StatusesConfig()}
                />
              </div>
            </div>
            <div class="flex w-full justify-between">
              <div>
                <FormInput
                  label="Imagen"
                  type="file"
                  name="image"
                  alt="Imagen de la receta"
                />
              </div>
              <Show when={recipe}>
                <div class="min-w-[160px]">
                  <p class="mb-2 block text-xs font-bold tracking-wide text-gray-700 uppercase hover:cursor-pointer">
                    Imagen actual
                  </p>
                  <a
                    href={getOptimizedImage(image(), "full").fallback.src}
                    target="_blank"
                  >
                    {!image() ? (
                      <div>
                        <span>(Sin imagen)</span>
                      </div>
                    ) : (
                      <OptimizedImage
                        class="h-[128px] w-full object-cover md:h-[256px]"
                        // The column sizes itself to the image: start at its
                        // minimum width (min-w-[160px]) at the desktop height
                        width={160}
                        height={256}
                        altTitle={recipe.data?.title}
                        filename={image()}
                        highPriority={false}
                      />
                    )}
                  </a>
                </div>
              </Show>
            </div>
          </div>

          <div class="mb-6 flex flex-wrap">
            <div class="w-full">
              <FormInput
                type="textarea"
                name="instructions"
                label="Instrucciones"
                rows="10"
                autocomplete="off"
                style={{ "min-height": "200px" }}
                value={initial ? initial.body : ""}
                required={true}
              />
            </div>
          </div>

          <div class="pb-4 md:pb-6">
            <CollapseComponent
              expanded={true}
              titleClasses="w-full py-3 rounded-lg border-2 border-secondary-dark/40"
              classes="py-3"
              title="🍏 Ingredientes 🍏"
            >
              <IngredientsForm recipe={initial} />
            </CollapseComponent>
          </div>

          <div class="pb-4 md:pb-6">
            <CollapseComponent
              expanded={true}
              titleClasses="w-full py-3"
              classes="py-3"
              title="🔗 Referencias 🔗"
            >
              <div class="[& .references-form]:border-2 border-solid">
                <Index each={references()}>
                  {(reference, index) => (
                    <>
                      <div class="mb-2 flex items-end">
                        <div class="grow">
                          <FormInput
                            type="text"
                            name="references[]"
                            label={`Referencia ${index + 1}`}
                            autocomplete="off"
                            required={false}
                            value={reference().value()}
                            id={reference().id}
                            onChange={changeReference}
                          />
                        </div>

                        <div class="ml-2 flex grow-0 items-center">
                          <button
                            class="btn my-0! px-2! py-3!"
                            disabled={references().length < 2}
                            onClick={(e) => {
                              e.preventDefault();
                              removeElement(
                                reference().id,
                                references,
                                setReferences,
                              );
                            }}
                          >
                            ❌
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </Index>
                <button class="btn btn-accent" onClick={addNewReference}>
                  Nueva referencia +
                </button>
              </div>
            </CollapseComponent>
          </div>
          <div class="pb-4 md:pb-6">
            <TagsInput
              name={"tags"}
              placeholder={"etiquetas (separadas por comas)"}
              label={"Etiquetas"}
              initialValue={initial?.data?.tags}
            />
          </div>

          {/* Saved and failed are toasts (showToast); this one has a link */}
          <div role="status" aria-live="polite">
            <Show when={saveState() === "expired"}>
              <p class="errors mb-3">
                Tu sesión ha caducado.{" "}
                <a href="/login" target="_blank" class="font-bold underline">
                  Inicia sesión en otra pestaña
                </a>{" "}
                y vuelve a pulsar Guardar: no perderás lo que has escrito.
              </p>
            </Show>
          </div>

          <button
            type="submit"
            class="btn w-full btn-primary"
            disabled={saveState() === "saving" || saveState() === "saved"}
          >
            {saveState() === "saving" ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </>
  );
}
