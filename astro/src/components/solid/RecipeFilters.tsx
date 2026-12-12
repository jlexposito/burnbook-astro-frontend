import type { Tag } from "@utils/interfaces";
import WeekMenuLink from "@solidcomponents/WeekMenuLink";
import { normalizeSearchText } from "@utils/recipeSearch";
import {
  createMemo,
  createEffect,
  createSignal,
  For,
  Show,
  onCleanup,
} from "solid-js";

interface RecipeFiltersProps {
  open: boolean;
  setOpen: (v: boolean) => void;
  search: string;
  setSearch: (v: string) => void;
  tagSearch: string;
  setTagSearch: (v: string) => void;
  activeTags: () => string[];
  setActiveTags: (tags: string[]) => void;
  toggleTag: (tag: string) => void;
  minTime: number | null;
  setMinTime: (v: number | null) => void;
  maxTime: number | null;
  setMaxTime: (v: number | null) => void;
  triedOnly: boolean;
  setTriedOnly: (v: boolean) => void;
  tags: Tag[];
  /** "Planificar" (planner mode), next to Filtros so it stays in view */
  plannerMode: boolean;
  togglePlannerMode: () => void;
}

export default function RecipeFilters(props: RecipeFiltersProps) {
  const sortedTags = createMemo(() =>
    [...props.tags].sort((a, b) => a.name.localeCompare(b.name)),
  );

  const filteredTags = createMemo(() => {
    const query = normalizeSearchText(props.tagSearch.trim());
    return sortedTags().filter((tag) =>
      normalizeSearchText(tag.name).includes(query),
    );
  });

  const selectedTags = createMemo(() =>
    filteredTags().filter((tag) => props.activeTags().includes(tag.name)),
  );

  // The active filters' line: closed by default, its parts in this order
  const [summaryOpen, setSummaryOpen] = createSignal(false);
  const activeSummary = createMemo(() => {
    const parts: string[] = [];
    if (props.search) parts.push(`"${props.search}"`);
    if (props.minTime != null) parts.push(`≥ ${props.minTime} min`);
    if (props.maxTime != null) parts.push(`≤ ${props.maxTime} min`);
    if (props.triedOnly) parts.push("Cocinadas");
    for (const tag of selectedTags()) parts.push(tag.name);
    return parts;
  });

  const clearSearch = () => props.setSearch("");
  const clearTagSearch = () => props.setTagSearch("");

  const anyFilterActive = () =>
    props.search ||
    props.tagSearch ||
    props.activeTags().length > 0 ||
    props.minTime != null ||
    props.maxTime != null ||
    props.triedOnly;

  const clearAllFilters = () => {
    props.setSearch("");
    props.setTagSearch("");
    props.setActiveTags([]);
    props.setMinTime(null);
    props.setMaxTime(null);
    props.setTriedOnly(false);
  };

  // --- Click outside logic ---
  createEffect(() => {
    if (!props.open) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      // Close only if click is outside the sticky container
      if (!target.closest(".sticky")) {
        props.setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    onCleanup(() =>
      document.removeEventListener("mousedown", handleClickOutside),
    );
  });

  return (
    // Solid, so the cards don't show through when they scroll under it; the
    // side shadows paint the page's margins (mx-3, 2xl:mx-12) too
    <div class="sticky top-0 z-40 flex flex-col bg-page pb-2 [box-shadow:-0.75rem_0_var(--color-page),0.75rem_0_var(--color-page)] 2xl:[box-shadow:-3rem_0_var(--color-page),3rem_0_var(--color-page)]">
      {/* Search + Filtros button */}
      <div class="flex items-center gap-2 p-4 px-0 pb-1">
        <div class="relative flex-1">
          <label for="searchRecipes" class="sr-only">
            Buscar recetas
          </label>
          <input
            id="searchRecipes"
            name="searchRecipes"
            type="text"
            placeholder="Nombre o ingrediente…"
            class="border-sm w-full rounded-sm border-1 bg-secondary bg-white py-2 pr-10! pl-3"
            value={props.search}
            onInput={(e) => props.setSearch(e.currentTarget.value)}
          />
          <Show when={props.search}>
            <button
              type="button"
              aria-label="Borrar búsqueda"
              class="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 bk-accent-hover items-center justify-center rounded-full bg-gray-200 text-lg text-gray-600 transition-transform duration-150"
              onClick={clearSearch}
            >
              &times;
            </button>
          </Show>
        </div>

        {/* On phones an icon, leaving the search room for its text; dark while
            the filters are open, like the other toolbar buttons when on;
            rectangular from sm up, as it always was */}
        <button
          type="button"
          class="toolbar-button aria-expanded:border-primary! aria-expanded:bg-primary aria-expanded:text-white aria-expanded:hover:bg-primary-accent sm:rounded-md"
          aria-label="Filtros"
          aria-expanded={props.open}
          title="Filtros"
          onClick={() => props.setOpen(!props.open)}
        >
          {/* Material "filter_alt": a funnel */}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            class="h-5 w-5 sm:hidden"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M4.25 5.61C6.27 8.2 10 13 10 13v6c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-6s3.72-4.8 5.74-7.39A.998.998 0 0 0 18.95 4H5.04c-.83 0-1.3.95-.79 1.61z" />
          </svg>
          <span class="hidden sm:inline" aria-hidden="true">
            Filtros
          </span>
          <span
            class={`hidden transition-transform duration-200 sm:inline-block ${props.open ? "rotate-180" : ""}`}
            aria-hidden="true"
          >
            ▼
          </span>
        </button>

        <button
          type="button"
          class="toolbar-button"
          aria-pressed={props.plannerMode}
          aria-label="Planificar"
          title="Elige recetas y obtén la lista de la compra"
          onClick={() => props.togglePlannerMode()}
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
          {/* Icon only on narrow phones, where the search box needs the room */}
          <span class="hidden sm:inline" aria-hidden="true">
            Planificar
          </span>
        </button>

        <WeekMenuLink />
      </div>

      {/* --- Filter panel with overlay shadow and z-index --- */}
      <div
        inert={!props.open}
        tabindex={props.open ? undefined : -1}
        class={`absolute top-full right-0 left-0 z-50 overflow-hidden rounded-sm border bg-white shadow-lg transition-[max-height,opacity,transform] duration-300 ease-out ${
          props.open
            ? "pointer-events-auto max-h-[500px] opacity-100"
            : "pointer-events-none max-h-0 opacity-0"
        }`}
      >
        <div class="max-h-[500px] space-y-4 overflow-y-auto p-4">
          {/* Time filters & Tried status in the same row */}
          <div class="flex flex-wrap items-end gap-2">
            <div class="min-w-[110px] flex-1">
              <label
                for="minTimeFilter"
                class="mb-1 block text-sm font-semibold"
              >
                Tiempo mínimo
              </label>
              <input
                id="minTimeFilter"
                name="minTimeFilter"
                type="number"
                placeholder="p. ej., 10"
                class="w-full rounded-sm border px-3 py-2"
                value={props.minTime ?? ""}
                onInput={(e) =>
                  props.setMinTime(
                    e.currentTarget.value
                      ? parseInt(e.currentTarget.value)
                      : null,
                  )
                }
              />
            </div>
            <div class="min-w-[110px] flex-1">
              <label
                for="maxTimeFilter"
                class="mb-1 block text-sm font-semibold"
              >
                Tiempo máximo
              </label>
              <input
                id="maxTimeFilter"
                name="maxTimeFilter"
                type="number"
                placeholder="p. ej., 30"
                class="w-full rounded-sm border px-3 py-2"
                value={props.maxTime ?? ""}
                onInput={(e) =>
                  props.setMaxTime(
                    e.currentTarget.value
                      ? parseInt(e.currentTarget.value)
                      : null,
                  )
                }
              />
            </div>
            <div class="flex items-center gap-2 pb-2.5">
              <input
                id="triedFilter"
                name="triedFilter"
                type="checkbox"
                class="checkbox"
                checked={props.triedOnly}
                onChange={(e) => props.setTriedOnly(e.currentTarget.checked)}
              />
              <label
                for="triedFilter"
                class="cursor-pointer text-sm font-semibold select-none"
              >
                Cocinadas
              </label>
            </div>
          </div>

          {/* Tag search */}
          <div>
            <label for="tagSearch" class="mb-1 block font-semibold">
              Búsqueda por etiquetas
            </label>
            <div class="relative mb-2">
              <input
                id="tagSearch"
                name="tagSearch"
                type="text"
                placeholder="Buscar etiquetas..."
                class="w-full rounded-sm border py-2 pr-10! pl-3"
                value={props.tagSearch}
                autocomplete="off"
                onInput={(e) => props.setTagSearch(e.currentTarget.value)}
              />
              <Show when={props.tagSearch}>
                <button
                  type="button"
                  aria-label="Borrar búsqueda de etiquetas"
                  class="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-gray-200 text-lg text-gray-600 transition-transform duration-150 hover:bg-gray-300 active:bg-gray-400"
                  onClick={clearTagSearch}
                >
                  &times;
                </button>
              </Show>
            </div>

            <Show when={filteredTags().length > 0}>
              <div>
                <h5 class="mb-1 font-semibold">Etiquetas disponibles</h5>
                <div class="tags flex flex-wrap gap-2">
                  <For each={filteredTags()}>
                    {(tag) => {
                      const isActive = () =>
                        props.activeTags().includes(tag.name);
                      return (
                        <button
                          onClick={() => props.toggleTag(tag.name)}
                          class="tag-square hover:cursor-pointer"
                          classList={{
                            "bk-accent": isActive(),
                            "bg-gray-200 text-black border-primary/20 hover:bg-gray-300":
                              !isActive(),
                          }}
                        >
                          {tag.name}
                        </button>
                      );
                    }}
                  </For>
                </div>
              </div>
            </Show>

            <Show when={anyFilterActive()}>
              <div class="mt-4 flex justify-start">
                <button
                  class="btn-primary rounded-md text-white"
                  onClick={clearAllFilters}
                >
                  Limpiar filtros
                </button>
              </div>
            </Show>
          </div>
        </div>
      </div>

      {/* Selected filters: one line (a summary) unless opened, so the
          default filters don't push the recipes down. It stays while the
          panel is open (which opens below it): hiding it made them jump */}
      <Show when={anyFilterActive()}>
        <div class="mt-2 mb-2 rounded-sm border border-gray-500 bg-white px-3 py-1.5 shadow">
          <div class="flex items-center gap-3">
            {/* The "!" beats global.css's unlayered button rule */}
            <button
              type="button"
              class="flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0! bg-transparent p-0! py-1! text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-accent"
              aria-expanded={summaryOpen()}
              aria-controls="active-filters"
              onClick={() => setSummaryOpen(!summaryOpen())}
            >
              <span
                class={`inline-block text-xs transition-transform motion-reduce:transition-none ${summaryOpen() ? "rotate-90" : ""}`}
                aria-hidden="true"
              >
                ▶
              </span>
              <span class="shrink-0 font-semibold whitespace-nowrap">
                Filtros activos ({activeSummary().length})
              </span>
              <Show when={!summaryOpen()}>
                <span class="hidden min-w-0 truncate text-primary/75 sm:inline">
                  {activeSummary().join(" · ")}
                </span>
              </Show>
            </button>
            {/* On phones a crossed-out funnel, like the filter button */}
            <button
              type="button"
              class="flex shrink-0 btn-accent items-center rounded-md px-3! py-1! text-sm"
              aria-label="Limpiar filtros"
              title="Limpiar filtros"
              onClick={clearAllFilters}
            >
              {/* Material "filter_alt_off" */}
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                class="h-5 w-5 sm:hidden"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M14.8 11.98 20.04 5.6c.51-.66.04-1.6-.79-1.6H7.83l6.97 7.98zM2.81 2.81 1.39 4.22 10 14v5c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-2.17l5.78 5.78 1.41-1.41L2.81 2.81z" />
              </svg>
              <span class="hidden sm:inline" aria-hidden="true">
                Limpiar
              </span>
            </button>
          </div>
          <Show when={summaryOpen()}>
            <div
              id="active-filters"
              class="flex flex-wrap items-center gap-1 pt-1 pb-1"
            >
              <Show when={props.search}>
                <span class="font-semibold">Búsqueda:</span>
                <span class="mr-2"> {props.search} </span>
              </Show>
              <Show when={props.minTime != null}>
                <span class="font-semibold">Tiempo mínimo:</span>
                <span class="mr-2"> {props.minTime} minutos</span>
              </Show>
              <Show when={props.maxTime != null}>
                <span class="font-semibold">Tiempo máximo:</span>
                <span class="mr-2"> {props.maxTime} minutos</span>
              </Show>
              <Show when={props.triedOnly}>
                <span class="font-semibold">Estado:</span>
                <span class="mr-2">Cocinadas</span>
              </Show>
              <Show when={selectedTags().length > 0}>
                <span class="font-semibold">Etiquetas:</span>
                <div class="tags flex max-h-[15lvh] flex-wrap gap-2 overflow-y-auto py-1 md:max-h-[15lvh]">
                  <For each={selectedTags()}>
                    {(tag) => (
                      <span class="tag-rounded">
                        {tag.name}
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={`Quitar ${tag.name}`}
                          onClick={() => props.toggleTag(tag.name)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              props.toggleTag(tag.name);
                            }
                          }}
                          class="tag-remove"
                        >
                          ×
                        </span>
                      </span>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}
