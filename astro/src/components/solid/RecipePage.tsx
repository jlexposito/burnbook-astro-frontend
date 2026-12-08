import { createSignal, createMemo, For, onCleanup, onMount } from "solid-js";

import type { RecipeSummary, Tag } from "@utils/interfaces";
import { isMobileDevice } from "@utils/mobileHelper";

import RecipeCard from "@solidcomponents/RecipeCard";
import RecipeFilters from "@solidcomponents/RecipeFilters";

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

  // Helper function to remove accents/diacritics
  const normalizeString = (str: string) =>
    str
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase();

  // ---- Filtered recipes ----
  const filteredRecipes = createMemo(() =>
    props.recipes.filter((r) => {
      // Normalize both the recipe title and the search input
      const nameOk = normalizeString(r.title).includes(
        normalizeString(search()),
      );
      const tagsOk =
        activeTags().length === 0 ||
        activeTags().some((t) => r.tags.includes(t));
      const timeOk =
        (!minTime() || (r.cooking_time ?? 0) >= minTime()) &&
        (!maxTime() || (r.cooking_time ?? Infinity) <= maxTime());

      // status is optional in the content schema
      const statusOk = !triedOnly() || r.status?.toLowerCase() === "tried";

      return nameOk && tagsOk && timeOk && statusOk;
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

        {/* Recipes grid */}
        <div
          role="main"
          class="recipes mt-4 grid auto-rows-fr grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4"
        >
          <For each={recipesToRender()}>
            {(recipe, index) => (
              <RecipeCard
                recipe={recipe}
                lazyLoad={index() + 1 > lazyLoadStartIndex()}
                highFetchPriority={index() + 1 <= highFetchPriorityIndex()}
              />
            )}
          </For>
        </div>
      </div>
    </>
  );
}
