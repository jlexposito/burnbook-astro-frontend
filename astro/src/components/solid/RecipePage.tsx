import {
  createSignal,
  createMemo,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";

import { useStore } from "@nanostores/solid";

import { $plan, addToPlan, removeFromPlan } from "@stores/plannerStore";
import type { RecipeSummary, Tag } from "@utils/interfaces";
import { isMobileDevice } from "@utils/mobileHelper";
import { searchRecipes } from "@utils/recipeSearch";

import RecipeCard from "@solidcomponents/RecipeCard";
import RecipeFilters from "@solidcomponents/RecipeFilters";
import PlannerBar from "@solidcomponents/planner/PlannerBar";
import PlanCardBadge from "@solidcomponents/planner/PlanCardBadge";

export default function RecipePage(props: {
  recipes: RecipeSummary[];
  tags: Tag[];
}) {
  // ---- Filters state ----
  const [open, setOpen] = createSignal(false);
  const [search, setSearch] = createSignal("");
  const [tagSearch, setTagSearch] = createSignal("");
  const [activeTags, setActiveTags] = createSignal<string[]>([]);
  const [minTime, setMinTime] = createSignal<number | null>(null);
  const [maxTime, setMaxTime] = createSignal<number | null>(null);
  const [triedOnly, setTriedOnly] = createSignal(true);

  // ---- Layout constants ----
  const ROWS_PER_LOAD = 4;
  const CARD_HEIGHT = 220;
  const TOP_OFFSET = 100;
  const EXTRA_ROWS = 1;

  // ---- Pagination ----
  const [visibleRows, setVisibleRows] = createSignal(ROWS_PER_LOAD);

  const getColumns = () => {
    if (typeof window === "undefined") return 1;
    const w = window.innerWidth;
    // Must match the grid classes below: md:2, lg:3 (xl:3), 2xl:4
    if (w < 768) return 1;
    if (w < 1024) return 2;
    if (w < 1536) return 3;
    return 4;
  };

  // The page is rendered on the server and then hydrated: the first render
  // must be identical on both sides, so it cannot depend on the window.
  // Start with the widest layout (enough cards for any screen) and switch to
  // the real column count and device type in onMount.
  const SERVER_COLUMNS = 4;
  const [columns, setColumns] = createSignal(SERVER_COLUMNS);
  const [isMobile, setIsMobile] = createSignal(false);

  // ---- Planner ----
  // The plan is in localStorage: nothing of it is rendered before onMount,
  // so the server and the first client render stay identical.
  const plan = useStore($plan);
  const [mounted, setMounted] = createSignal(false);
  const [plannerMode, setPlannerMode] = createSignal(false);
  const PLANNER_MODE_KEY = "plannerMode";
  const togglePlannerMode = () => {
    const on = !plannerMode();
    setPlannerMode(on);
    try {
      sessionStorage.setItem(PLANNER_MODE_KEY, on ? "1" : "");
    } catch {
      // No storage: the mode just isn't remembered
    }
  };
  const planCount = () => (mounted() ? Object.keys(plan()).length : 0);
  const togglePlan = (recipe: RecipeSummary) =>
    recipe.slug in plan()
      ? removeFromPlan(recipe.slug)
      : addToPlan(recipe.slug, recipe.servings);

  // ---- Tags ----
  const tags = () => props.tags ?? [];

  // ---- Helpers ----
  const lazyLoadStartIndex = (): number => {
    return isMobile() ? 5 : 20;
  };

  const highFetchPriorityIndex = (): number => {
    return isMobile() ? 3 : 8;
  };

  const calculateInitialRows = (): number => {
    if (typeof window === "undefined") return ROWS_PER_LOAD;

    const height = document.documentElement.clientHeight;
    const usableHeight = Math.max(0, height - TOP_OFFSET);

    return Math.max(
      Math.ceil(usableHeight / CARD_HEIGHT) + EXTRA_ROWS,
      ROWS_PER_LOAD,
    );
  };

  // ---- Mount logic ----
  onMount(() => {
    // Values that need the browser (see SERVER_COLUMNS above)
    setMounted(true);
    try {
      setPlannerMode(sessionStorage.getItem(PLANNER_MODE_KEY) === "1");
    } catch {
      // No storage: planner mode starts off
    }
    setIsMobile(isMobileDevice());
    setColumns(getColumns());

    // Initial pagination (only once)
    setVisibleRows((v) => Math.max(v, calculateInitialRows()));

    const resizeHandler = () => {
      const newColumns = getColumns();

      // Only react if columns actually change
      if (newColumns !== columns()) {
        setColumns(newColumns);

        // NEVER shrink visibleRows on resize
        setVisibleRows((v) => Math.max(v, calculateInitialRows()));
      }
    };

    // Throttle to one check per animation frame
    let scrollScheduled = false;
    const loadMoreIfNeeded = () => {
      scrollScheduled = false;
      const scrollPos = window.scrollY + window.innerHeight;
      const pageHeight = document.documentElement.scrollHeight;

      if (
        scrollPos > pageHeight - 300 &&
        recipesToRender().length < filteredRecipes().length
      ) {
        setVisibleRows((v) => v + ROWS_PER_LOAD);
      }
    };
    const scrollHandler = () => {
      if (scrollScheduled) return;
      scrollScheduled = true;
      requestAnimationFrame(loadMoreIfNeeded);
    };

    window.addEventListener("resize", resizeHandler);
    window.addEventListener("scroll", scrollHandler, { passive: true });

    // onMount ignores returned functions: cleanup must be registered with onCleanup
    onCleanup(() => {
      window.removeEventListener("resize", resizeHandler);
      window.removeEventListener("scroll", scrollHandler);
    });
  });

  // ---- Filtered recipes ----
  const filteredRecipes = createMemo(() =>
    searchRecipes(props.recipes, search()).filter((r) => {
      const tagsOk =
        activeTags().length === 0 ||
        activeTags().some((t) => r.tags.includes(t));
      const timeOk =
        (!minTime() || (r.cooking_time ?? 0) >= minTime()) &&
        (!maxTime() || (r.cooking_time ?? Infinity) <= maxTime());

      // status is optional in the content schema
      const statusOk = !triedOnly() || r.status?.toLowerCase() === "tried";

      return tagsOk && timeOk && statusOk;
    }),
  );

  // ---- Recipes to render ----
  const recipesToRender = createMemo(() => {
    const max = visibleRows() * columns();
    return filteredRecipes().slice(0, max);
  });

  const toggleTag = (tag: string) =>
    setActiveTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );

  return (
    <>
      <div role="main" class="mx-3 my-6 pb-4 2xl:mx-12">
        <RecipeFilters
          open={open()}
          setOpen={setOpen}
          search={search()}
          setSearch={setSearch}
          tagSearch={tagSearch()}
          setTagSearch={setTagSearch}
          activeTags={activeTags}
          setActiveTags={setActiveTags}
          toggleTag={toggleTag}
          minTime={minTime()}
          setMinTime={setMinTime}
          maxTime={maxTime()}
          setMaxTime={setMaxTime}
          triedOnly={triedOnly()}
          setTriedOnly={setTriedOnly}
          tags={tags()}
        />

        <div class="mt-3 flex justify-end">
          <button
            type="button"
            class="toolbar-button"
            aria-pressed={plannerMode()}
            title="Elige recetas y obtén la lista de la compra"
            onClick={togglePlannerMode}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              class="h-5 w-5"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2M1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1.003 1.003 0 0 0 20 4H5.21l-.94-2zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2" />
            </svg>
            <span>Planificar</span>
          </button>
        </div>

        {/* Recipes grid */}
        <div
          role="main"
          class="recipes mt-4 grid auto-rows-fr grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4"
        >
          <For each={recipesToRender()}>
            {(recipe, index) => (
              // In planner mode a click anywhere on the card adds the recipe
              // to the plan (or takes it out) instead of opening it
              <div
                class="group relative"
                onClick={(event) => {
                  if (!mounted() || !plannerMode()) return;
                  event.preventDefault();
                  togglePlan(recipe);
                }}
              >
                <RecipeCard
                  recipe={recipe}
                  lazyLoad={index() + 1 > lazyLoadStartIndex()}
                  highFetchPriority={index() + 1 <= highFetchPriorityIndex()}
                />
                <Show when={mounted() && plannerMode()}>
                  <PlanCardBadge inPlan={recipe.slug in plan()} />
                </Show>
              </div>
            )}
          </For>
        </div>
        <Show when={planCount() > 0}>
          <PlannerBar count={planCount()} />
        </Show>
        <Show when={filteredRecipes().length === 0}>
          <p class="mt-8 text-center text-gray-600">
            No hay recetas que coincidan con la búsqueda y los filtros.
          </p>
        </Show>
      </div>
    </>
  );
}
