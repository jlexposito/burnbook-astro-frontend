import { useStore } from "@nanostores/solid";
import {
  createMemo,
  createResource,
  createSignal,
  For,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from "solid-js";

import {
  $plan,
  $planChecked,
  clearPlan,
  removeFromPlan,
  setPlanServings,
  togglePlanChecked,
  uncheckAllPlanItems,
} from "@stores/plannerStore";
import {
  groupIngredients,
  MAX_SERVINGS,
  MIN_SERVINGS,
  planRecipes,
  recipeLines,
  shoppingListText,
  telegramListUrl,
  type PlanGroup,
  type PlannerRecipe,
} from "@utils/planner";
import { copyText } from "@utils/clipboard";
import { showToast } from "@utils/toasts";
import HomeLink from "@solidcomponents/HomeLink";
import WeekMenuLink from "@solidcomponents/WeekMenuLink";
import TextSizeControl from "@solidcomponents/TextSizeControl";
import PlannerSkeleton from "@solidcomponents/planner/PlannerSkeleton";

export const PLANNER_DATA_PATH = "/planner-data.json";
// The confirmed shopping list is at /plan#lista (back and reload keep it)
const LIST_HASH = "#lista";

/** Every recipe as the planner (and the week menu) needs it */
export async function fetchRecipes(): Promise<PlannerRecipe[]> {
  const response = await fetch(PLANNER_DATA_PATH);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function OptionalBadge() {
  return (
    <span class="ml-2 rounded-sm bg-secondary/50 px-1.5 py-0.5 text-xs font-semibold text-primary">
      opcional
    </span>
  );
}

export default function PlannerPage() {
  const plan = useStore($plan);
  const checked = useStore($planChecked);
  const [recipes] = createResource(fetchRecipes);
  // client:only, so the address can be read from the start (the loading
  // placeholder then shows the right step)
  const [showList, setShowList] = createSignal(
    window.location.hash === LIST_HASH,
  );
  const [copyState, setCopyState] = createSignal<"" | "copied" | "failed">("");

  onMount(() => {
    const sync = () => setShowList(window.location.hash === LIST_HASH);
    sync();
    window.addEventListener("hashchange", sync);
    onCleanup(() => window.removeEventListener("hashchange", sync));
  });

  const planned = createMemo(() => planRecipes(plan(), recipes() ?? []));
  const groups = createMemo(() => groupIngredients(planned()));

  const goToList = () => {
    window.location.hash = LIST_HASH;
    window.scrollTo(0, 0);
  };
  const goToRecipes = () => {
    history.pushState(null, "", window.location.pathname);
    setShowList(false);
    window.scrollTo(0, 0);
  };
  // Ticked lines are what the cook already has: left out of the copy
  // The list puts what the cook already has (ticked) at the end
  const toBuyGroups = createMemo(() =>
    groups().filter((g) => !checked().includes(g.key)),
  );
  const haveGroups = createMemo(() =>
    groups().filter((g) => checked().includes(g.key)),
  );
  const toBuy = () => toBuyGroups().length;
  // The phone's share menu (WhatsApp, Notes…), where the browser has one
  const [canShare, setCanShare] = createSignal(false);
  onMount(() => setCanShare(typeof navigator.share === "function"));
  const shareList = async () => {
    try {
      await navigator.share({
        title: "Lista de la compra",
        text: shoppingListText(groups(), checked()),
      });
    } catch {
      // Closed without sharing (AbortError) or refused: nothing to do
    }
  };
  const copyList = async () => {
    const ok = await copyText(shoppingListText(groups(), checked()));
    setCopyState(ok ? "copied" : "failed");
    if (ok) {
      const items = toBuy();
      showToast(
        `Lista copiada (${items} ${items === 1 ? "producto" : "productos"}). Pégala donde quieras.`,
      );
    } else
      showToast(
        "No se ha podido copiar la lista. Selecciónala y cópiala a mano.",
        "error",
      );
    setTimeout(() => setCopyState(""), 2500);
  };
  const emptyPlan = () => {
    if (confirm("¿Quitar todas las recetas del plan?")) {
      clearPlan();
      goToRecipes();
      showToast("Plan vaciado.");
    }
  };

  // The line just ticked or unticked, animated where it lands
  const [moved, setMoved] = createSignal<string | null>(null);
  const toggleItem = (key: string, id: string) => {
    setMoved(key);
    togglePlanChecked(key);
    // The line is rebuilt in the other list: keep the keyboard on it,
    // without scrolling the page to where it went
    requestAnimationFrame(() =>
      document.getElementById(id)?.focus({ preventScroll: true }),
    );
  };

  // One shopping-list line; ticking it moves it between the two lists
  const renderItem = (group: PlanGroup) => {
    const id = `plan-item-${group.key.replace(/[^a-z0-9]+/g, "-")}`;
    const isChecked = () => checked().includes(group.key);
    // Which recipe each amount is for: folded, opened on demand
    const [open, setOpen] = createSignal(false);
    return (
      <li
        class="break-inside-avoid px-4 py-3 transition-colors hover:bg-secondary-soft/40"
        classList={{ "motion-safe:animate-list-in": moved() === group.key }}
      >
        <div class="flex items-start gap-2">
          <label
            for={id}
            class="flex min-w-0 flex-1 cursor-pointer items-start gap-3"
          >
            <input
              id={id}
              type="checkbox"
              class="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-primary"
              checked={isChecked()}
              onChange={() => toggleItem(group.key, id)}
            />
            <span class={isChecked() ? "line-through opacity-60" : ""}>
              <span class="text-lg font-semibold">{group.name}</span>
              <Show when={group.total.length}>
                <span class="text-lg">: {group.total.join(" + ")}</span>
              </Show>
              <Show when={group.optionalTotal.length}>
                <span class="text-gray-600">
                  {group.total.length ? " · " : ": "}
                  opcional {group.optionalTotal.join(" + ")}
                </span>
              </Show>
            </span>
          </label>
          <button
            type="button"
            class="shrink-0 rounded-sm border-0! p-1! text-gray-600 hover:text-primary"
            aria-expanded={open()}
            aria-controls={`${id}-sources`}
            aria-label={`De qué receta viene «${group.name}»`}
            title="De qué receta viene"
            onClick={() => setOpen(!open())}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              class={`h-5 w-5 transition-transform ${open() ? "rotate-180" : ""}`}
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M7 10l5 5 5-5z" />
            </svg>
          </button>
        </div>
        <Show when={open()}>
          <ul
            id={`${id}-sources`}
            class="mt-1 ml-8 space-y-0.5 text-sm text-gray-700"
          >
            <For each={group.sources}>
              {(source) => (
                <li>
                  <span class="font-medium">{source.title}:</span> {source.text}
                  <Show when={source.optional}>
                    <OptionalBadge />
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </li>
    );
  };

  return (
    // recipe-text: A−/A+ scale the text (not the buttons, which reset it)
    <div class="@container mx-auto px-4 py-6 recipe-text xl:w-[75%]">
      <Switch>
        <Match when={recipes.error}>
          <p class="errors" role="alert">
            No se han podido cargar las recetas. Recarga la página para volver a
            intentarlo.
          </p>
        </Match>
        <Match when={recipes.loading}>
          <PlannerSkeleton step={showList() ? "list" : "plan"} />
        </Match>
        <Match when={planned().length === 0}>
          <h1 class="mb-4 text-3xl font-bold text-primary">Plan</h1>
          <p class="mb-6 text-lg">
            Aún no has elegido recetas. En la página principal, pulsa
            «Planificar» y añade las que quieras cocinar.
          </p>
          <div class="flex flex-wrap gap-2">
            <HomeLink />
            <WeekMenuLink />
          </div>
        </Match>

        {/* Step 1: the recipes, their servings and their ingredients */}
        <Match when={!showList()}>
          <h1 class="text-3xl font-bold text-primary">Plan</h1>
          {/* All the actions, at hand at the top however long the plan */}
          <div class="sticky top-0 z-30 -mx-4 mb-4 flex flex-wrap items-center gap-2 border-b-2 border-secondary-dark/40 bg-page px-4 pt-2 pb-3 recipe-text [--recipe-text-scale:1]">
            <HomeLink />
            <WeekMenuLink />
            <button type="button" class="toolbar-button" onClick={emptyPlan}>
              {/* Material "delete sweep" (outline): empties the whole plan */}
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                class="h-5 w-5"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M15 16h4v2h-4zm0-8h7v2h-7zm0 4h6v2h-6zM3 18c0 1.1.9 2 2 2h6c1.1 0 2-.9 2-2V8H3zm2-8h6v8H5zm5-6H6L5 5H2v2h12V5h-3z" />
              </svg>
              <span>Vaciar plan</span>
            </button>
            <TextSizeControl />
            <button
              type="button"
              class="toolbar-button-primary"
              onClick={goToList}
            >
              <span>Confirmar: lista de la compra</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>

          <ul class="grid items-start gap-4 @4xl:grid-cols-2 @7xl:grid-cols-3">
            <For each={planned()}>
              {({ recipe, servings }) => (
                <li class="relative rounded-lg border-2 border-secondary-dark/40 bg-white p-4 shadow-sm">
                  {/* The title gets the whole width, the servings below it; removing
                      is bottom right, away from them */}
                  <div class="flex flex-col gap-2">
                    <h2 class="min-w-0 text-xl font-bold break-words">
                      <a
                        href={`/recipes/${recipe.slug}`}
                        class="text-primary hover:underline"
                      >
                        {recipe.title}
                      </a>
                      {/* A draft may still miss ingredients for the list */}
                      <Show when={recipe.status?.toLowerCase() === "draft"}>
                        <span
                          class="ml-2 inline-block bk-accent rounded-full px-2.5 py-0.5 align-middle text-xs font-semibold"
                          title="Receta sin revisar: puede que falten ingredientes"
                        >
                          Borrador
                        </span>
                      </Show>
                    </h2>
                    <div class="flex items-center gap-3 recipe-text [--recipe-text-scale:1]">
                      <div
                        class="toolbar-group"
                        role="group"
                        aria-label={`Raciones de «${recipe.title}»`}
                      >
                        <button
                          type="button"
                          class="toolbar-segment text-lg"
                          aria-label="Una ración menos"
                          disabled={servings <= MIN_SERVINGS}
                          onClick={() =>
                            setPlanServings(recipe.slug, servings - 1)
                          }
                        >
                          −
                        </button>
                        <span
                          class="min-w-24 text-center text-sm font-semibold text-primary"
                          aria-live="polite"
                        >
                          {servings} {servings === 1 ? "ración" : "raciones"}
                        </span>
                        <button
                          type="button"
                          class="toolbar-segment text-lg"
                          aria-label="Una ración más"
                          disabled={servings >= MAX_SERVINGS}
                          onClick={() =>
                            setPlanServings(recipe.slug, servings + 1)
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                  {/* Closed by default: the plan reads as a list of recipes */}
                  <details class="group mt-2 pr-12">
                    <summary class="inline-flex cursor-pointer list-none items-center gap-1 rounded-sm py-1 text-sm font-semibold text-primary/80 select-none hover:text-primary focus-visible:outline-2 focus-visible:outline-primary-accent [&::-webkit-details-marker]:hidden">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        class="h-5 w-5 transition-transform group-open:rotate-90"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
                      </svg>
                      Ingredientes ({recipeLines(recipe, servings).length})
                    </summary>
                    <ul class="mt-1 space-y-1 pl-6">
                      <For each={recipeLines(recipe, servings)}>
                        {(line) => (
                          <li class={line.optional ? "text-gray-600" : ""}>
                            {line.text}
                            <Show when={line.optional}>
                              <OptionalBadge />
                            </Show>
                          </li>
                        )}
                      </For>
                    </ul>
                  </details>
                  <button
                    type="button"
                    class="absolute right-3 bottom-3 toolbar-button px-2.5! recipe-text [--recipe-text-scale:1]"
                    aria-label={`Quitar «${recipe.title}» del plan`}
                    title="Quitar del plan"
                    onClick={() => removeFromPlan(recipe.slug)}
                  >
                    {/* Material "delete" (outline) */}
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      class="h-5 w-5"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M16 9v10H8V9zm-1.5-6h-5l-1 1H5v2h14V4h-3.5zM18 7H6v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2z" />
                    </svg>
                  </button>
                </li>
              )}
            </For>
          </ul>
        </Match>

        {/* Step 2: the shopping list, grouped by ingredient */}
        <Match when={showList()}>
          <div class="mb-3">
            <h1 class="text-3xl font-bold text-primary">Lista de la compra</h1>
            <div class="mt-2 flex flex-wrap items-center gap-2 recipe-text [--recipe-text-scale:1]">
              <HomeLink />
              <button
                type="button"
                class="toolbar-button"
                onClick={goToRecipes}
              >
                <span aria-hidden="true">←</span>
                <span>Volver al plan</span>
              </button>
              <TextSizeControl />
            </div>
          </div>
          <p class="mb-6 text-gray-700">
            Para{" "}
            {planned()
              .map(
                ({ recipe, servings }) =>
                  `${recipe.title} (${servings} ${servings === 1 ? "ración" : "raciones"})`,
              )
              .join(", ")}
            .
          </p>

          <div class="rounded-lg border-2 border-secondary-dark/40 bg-white">
            {/* Sticky: "Copiar lista" stays in reach while scrolling the list */}
            <div class="sticky top-0 z-10 flex items-start justify-between gap-3 rounded-t-md border-b-2 border-secondary-dark/40 bg-white p-4 shadow-sm">
              <p class="min-w-0 flex-1 text-sm text-gray-700">
                Marca lo que ya tienes: se tacha y no se copia en la lista.
                <span class="block font-semibold text-primary">
                  {toBuy()} de {groups().length} por comprar
                </span>
              </p>
              <div class="flex shrink-0 flex-col items-stretch gap-2 recipe-text [--recipe-text-scale:1] sm:flex-row">
                <Show when={canShare()}>
                  <button
                    type="button"
                    class="toolbar-button-primary disabled:hover:bg-primary!"
                    disabled={toBuy() === 0}
                    title="Envía lo que falta por WhatsApp, notas, correo…"
                    onClick={shareList}
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      class="h-5 w-5"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92" />
                    </svg>
                    <span>Compartir</span>
                  </button>
                </Show>
                <button
                  type="button"
                  class={
                    canShare()
                      ? "toolbar-button"
                      : "toolbar-button-primary disabled:hover:bg-primary!"
                  }
                  disabled={toBuy() === 0}
                  title={
                    toBuy() === 0
                      ? "Lo tienes todo: no hay nada que copiar"
                      : "Copia lo que falta (sin lo marcado)"
                  }
                  onClick={copyList}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    class="h-5 w-5"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <Show
                      when={copyState() === "copied"}
                      fallback={
                        <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2m0 16H8V7h11z" />
                      }
                    >
                      <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                    </Show>
                  </svg>
                  <span>{copyState() === "copied" ? "Copiada" : "Copiar"}</span>
                </button>
                {/* Opens Telegram with "/add" and the list, to send to the bot */}
                <a
                  href={
                    toBuy() === 0
                      ? undefined
                      : telegramListUrl(groups(), checked())
                  }
                  class={`toolbar-button ${toBuy() === 0 ? "pointer-events-none opacity-50" : ""}`}
                  aria-disabled={toBuy() === 0}
                  title="Abre Telegram con /add y lo que falta"
                >
                  {/* Material "send" (outline) */}
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    class="h-5 w-5"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M4.01 6.03l7.51 3.22-7.52-1 .01-2.22m7.5 8.72L4 17.97v-2.22l7.51-1M2.01 3 2 10l15 2-15 2 .01 7L23 12z" />
                  </svg>
                  <span>Telegram</span>
                </a>
              </div>
            </div>
            {/* Both lists read down each column, a dotted rule between them; every
                item has a bottom border, so the last of each column has one too */}
            <ul class="gap-x-8 @4xl:columns-2 @4xl:[column-rule:2px_dotted_color-mix(in_oklab,var(--color-secondary-dark)_60%,transparent)] [&>li]:border-b [&>li]:border-secondary-dark/40">
              <For each={toBuyGroups()}>{renderItem}</For>
            </ul>
            <Show when={toBuyGroups().length === 0 && haveGroups().length}>
              <p class="px-4 py-6 text-center text-lg font-semibold text-primary">
                ¡Lo tienes todo! 🎉
              </p>
            </Show>
            <Show when={haveGroups().length}>
              <div class="mt-4 flex items-center justify-between gap-2 border-t-2 border-dashed border-secondary-dark/60 px-4 pt-3 pb-1">
                <h3 class="text-sm font-bold tracking-wide text-gray-600 uppercase">
                  Ya lo tienes ({haveGroups().length})
                </h3>
                <button
                  type="button"
                  class="cursor-pointer rounded-sm border-0! bg-transparent p-1! text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary-accent"
                  onClick={uncheckAllPlanItems}
                >
                  Desmarcar todo
                </button>
              </div>
              <ul class="gap-x-8 @4xl:columns-2 @4xl:[column-rule:2px_dotted_color-mix(in_oklab,var(--color-secondary-dark)_60%,transparent)] [&>li]:border-b [&>li]:border-secondary-dark/30">
                <For each={haveGroups()}>{renderItem}</For>
              </ul>
            </Show>
          </div>

          <div class="mt-6">
            <button type="button" class="toolbar-button" onClick={goToRecipes}>
              <span aria-hidden="true">←</span>
              <span>Volver al plan</span>
            </button>
          </div>
        </Match>
      </Switch>
    </div>
  );
}
