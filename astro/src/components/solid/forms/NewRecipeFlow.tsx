import {
  createSignal,
  lazy,
  Match,
  onCleanup,
  onMount,
  Show,
  Suspense,
  Switch,
} from "solid-js";

import type { RecipeDraft } from "@utils/interfaces";
import {
  getRecipeImport,
  startRecipeImport,
  type RecipeImportResult,
} from "@utils/api";

// The full form is most of the page's JavaScript: step 1 doesn't wait for
// it, and it is fetched in the background as soon as step 1 is ready
const loadRecipeForm = () => import("@solidcomponents/forms/RecipeForm");
const RecipeForm = lazy(loadRecipeForm);
import ImportingIndicator from "@solidcomponents/forms/ImportingIndicator";
import RecipeStepper from "@solidcomponents/forms/RecipeStepper";
// Dev only: the dynamic import is dead code in production builds
const MockBanner = import.meta.env.DEV
  ? lazy(() => import("@solidcomponents/forms/MockBanner"))
  : () => null;
import DismissibleNotice from "@solidcomponents/DismissibleNotice";

// The import (cooked.wiki + Gemini) usually takes 10–40 s
const POLL_INTERVAL_MS = 3000;
const MAX_WAIT_MS = 3 * 60 * 1000;

const FAILURE_MESSAGES: Record<string, string> = {
  extract:
    "No se ha encontrado una receta en ese enlace. Añádela a mano (puedes usar «Pegar ingredientes»).",
  unavailable:
    "Gemini no está disponible ahora mismo (cuota agotada o saturado). Añádela a mano o vuelve a intentarlo más tarde.",
  error: "No se ha podido importar la receta. Añádela a mano.",
};

type Step = "link" | "importing" | "review" | "manual" | "saved";

type ImportedRecipe = Extract<RecipeImportResult, { status: "done" }>["recipe"];

const toDraft = (recipe: ImportedRecipe): RecipeDraft => ({
  data: {
    title: recipe.title,
    cooking_time: recipe.cooking_time,
    servings: recipe.servings,
    status: recipe.status,
    tags: recipe.tags,
    references: recipe.references,
    ingredients: recipe.ingredients,
  },
  body: recipe.instructions,
});

const wait = (ms: number) =>
  new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * The new recipe page. Step 1 imports a link with the same Gemini import as
 * the Telegram bot, then shows the form filled in to review (or saves it
 * straight away as a draft). If the import fails, step 2 is the empty form.
 */
export default function NewRecipeFlow(props: { action: string }) {
  const [step, setStep] = createSignal<Step>("link");
  const [url, setUrl] = createSignal("");
  const [saveDirectly, setSaveDirectly] = createSignal(false);
  // Why the user is back on step 1 or on the manual form
  const [message, setMessage] = createSignal("");
  const [expired, setExpired] = createSignal(false);
  const [draft, setDraft] = createSignal<RecipeDraft>();
  const [savedTitle, setSavedTitle] = createSignal("");

  // Bumped to stop polling an import the user left (or a newer one)
  let importRun = 0;
  onCleanup(() => importRun++);
  onMount(() => void loadRecipeForm());

  const backToLink = (why: string) => {
    setMessage(why);
    setStep("link");
  };
  const toManual = (why = "") => {
    importRun++;
    setMessage(why);
    setStep("manual");
  };
  const sessionExpired = () => {
    setExpired(true);
    backToLink("");
  };

  const handleResult = (result: RecipeImportResult) => {
    if (result.status === "done") {
      setDraft(toDraft(result.recipe));
      setStep("review");
    } else if (result.status === "saved") {
      setSavedTitle(result.title);
      setStep("saved");
    } else if (result.status === "exists") {
      backToLink(`Ya existe una receta con este enlace: «${result.title}».`);
    } else if (result.status === "failed") {
      toManual(FAILURE_MESSAGES[result.reason] ?? FAILURE_MESSAGES.error);
    }
  };

  const importLink = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault();
    const link = url().trim();
    if (!link) return;
    const run = ++importRun;
    setMessage("");
    setExpired(false);
    setStep("importing");

    let started: { status: number; data: unknown };
    try {
      started = await startRecipeImport(link, saveDirectly());
    } catch (error) {
      console.error("Starting the import failed", error);
      toManual("No se ha podido conectar con el servidor. Añádela a mano.");
      return;
    }
    if (run !== importRun) return;
    if (started.status === 401) return sessionExpired();
    if (started.status === 400)
      return backToLink("El enlace no es válido: copia la dirección completa.");
    if (started.status === 409) {
      const title = (started.data as { title?: string })?.title ?? "";
      return backToLink(`Ya existe una receta con este enlace: «${title}».`);
    }
    if (started.status === 429)
      return toManual(
        "Has importado demasiadas recetas seguidas. Añádela a mano o espera un rato.",
      );
    const task = (started.data as { task?: string })?.task;
    if (started.status !== 202 || !task)
      return toManual(FAILURE_MESSAGES.error);

    const deadline = Date.now() + MAX_WAIT_MS;
    while (Date.now() < deadline) {
      await wait(POLL_INTERVAL_MS);
      if (run !== importRun) return;
      let polled: { status: number; data: unknown };
      try {
        polled = await getRecipeImport(task);
      } catch {
        continue; // a dropped connection: try again on the next round
      }
      if (run !== importRun) return;
      if (polled.status === 401) return sessionExpired();
      const result = polled.data as RecipeImportResult;
      if (polled.status === 200 && result?.status !== "pending")
        return handleResult(result);
    }
    toManual("La importación está tardando demasiado. Añádela a mano.");
  };

  const reset = () => {
    setUrl("");
    setDraft(undefined);
    backToLink("");
  };

  // Step 2 is reviewing an import, or filling the form by hand
  const stepperSteps = () => [
    { label: "Enlace" },
    { label: step() === "manual" ? "Rellenar a mano" : "Revisar" },
    { label: "Guardada" },
  ];
  const stepperCurrent = () =>
    ({ link: 0, importing: 0, review: 1, manual: 1, saved: 3 })[step()];

  return (
    <>
      <Suspense>
        <MockBanner />
      </Suspense>
      <RecipeStepper steps={stepperSteps()} current={stepperCurrent()} />
      <Suspense
        fallback={<p class="py-12 text-center">Cargando formulario…</p>}
      >
        <Switch>
          <Match when={step() === "importing"}>
            <div class="p-5 md:p-8">
              <ImportingIndicator />
              <div class="mt-6 text-center">
                <button
                  type="button"
                  class="btn btn-accent"
                  onClick={() => toManual()}
                >
                  Añadir a mano
                </button>
              </div>
            </div>
          </Match>

          <Match when={step() === "link"}>
            <form class="space-y-4 p-5 md:p-8" onSubmit={importLink}>
              <div>
                <label
                  for="recipe-link"
                  class="mb-2 block text-xs font-bold tracking-wide text-gray-700 uppercase"
                >
                  Enlace de la receta
                </label>
                <input
                  id="recipe-link"
                  type="url"
                  class="w-full px-3"
                  placeholder="https://www.instagram.com/p/…"
                  autocomplete="off"
                  required
                  value={url()}
                  onInput={(e) => setUrl(e.currentTarget.value)}
                />
                <p class="mt-1 text-sm text-gray-600">
                  Se importa con Gemini, como con el bot de Telegram, y después
                  puedes revisarla antes de guardarla.
                </p>
              </div>
              <label class="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={saveDirectly()}
                  onChange={(e) => setSaveDirectly(e.currentTarget.checked)}
                />
                Guardar sin revisar (como borrador)
              </label>
              <div role="status" aria-live="polite">
                <Show when={message()}>
                  <p class="errors">{message()}</p>
                </Show>
                <Show when={expired()}>
                  <p class="errors">
                    Tu sesión ha caducado.{" "}
                    <a
                      href="/login?next=%2Frecipes%2Fnew%2F"
                      class="font-bold underline"
                    >
                      Inicia sesión de nuevo
                    </a>
                    .
                  </p>
                </Show>
              </div>
              <div class="flex flex-wrap gap-4">
                <button type="submit" class="btn btn-primary">
                  Importar
                </button>
                <button
                  type="button"
                  class="btn btn-accent"
                  onClick={() => toManual()}
                >
                  Añadir a mano
                </button>
              </div>
            </form>
          </Match>

          <Match when={step() === "review"}>
            <RecipeForm
              action={props.action}
              draft={draft()}
              notice={
                <DismissibleNotice class="rounded-sm border border-green-600 bg-green-50 px-4 py-3 text-green-800">
                  Receta importada. Revísala y pulsa Guardar: todavía no está
                  guardada.
                </DismissibleNotice>
              }
            />
          </Match>

          <Match when={step() === "manual"}>
            <RecipeForm
              action={props.action}
              notice={
                <Show when={message()}>
                  <DismissibleNotice class="errors">
                    {message()}
                  </DismissibleNotice>
                </Show>
              }
            />
          </Match>

          <Match when={step() === "saved"}>
            <div class="space-y-4 p-5 md:p-8" role="status">
              <p class="rounded-sm border border-green-600 bg-green-50 px-4 py-3 text-green-800">
                Receta «{savedTitle()}» guardada como borrador. Aparecerá en la
                web en unos minutos.
              </p>
              <div class="flex flex-wrap gap-4">
                <button type="button" class="btn btn-primary" onClick={reset}>
                  Importar otra
                </button>
                <a href="/" class="btn btn-accent">
                  Ir al inicio
                </a>
              </div>
            </div>
          </Match>
        </Switch>
      </Suspense>
    </>
  );
}
