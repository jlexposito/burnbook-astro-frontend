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

import HomeLink from "@solidcomponents/HomeLink";
import TextSizeControl from "@solidcomponents/TextSizeControl";
import { fetchRecipes } from "@solidcomponents/planner/PlannerPage";
import WeekMenuSkeleton from "@solidcomponents/planner/WeekMenuSkeleton";
import { $plan, setPlan } from "@stores/plannerStore";
import { $weekMenu, updateWeekMenu } from "@stores/weekMenuStore";
import { clampServings, MAX_SERVINGS, MIN_SERVINGS } from "@utils/planner";
import { normalizeSearchText } from "@utils/recipeSearch";
import { showToast, showToastAfterNavigation } from "@utils/toasts";
import { weekMenuImage } from "@utils/weekMenuImage";
import {
  addMenuToPlan,
  candidates,
  DAYS,
  emptySlots,
  generateSlots,
  MEALS,
  menuToPlan,
  moveSlot,
  pickRecipe,
  tagCounts,
  type Slot,
} from "@utils/weekMenu";

// The "!" beats global.css's unlayered button rule (1px grey border, padding)
const ICON_BUTTON =
  "flex h-9 w-9 shrink-0 print:hidden cursor-pointer items-center justify-center rounded-full border-0! bg-transparent p-0! text-primary hover:bg-secondary-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary-accent disabled:cursor-not-allowed disabled:opacity-30";
const STEP_BUTTON =
  "h-9 w-9 rounded-full border-2! border-primary! p-0! text-xl leading-none text-primary hover:bg-primary hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-accent disabled:cursor-not-allowed disabled:opacity-40";

// Material icons (outline), as elsewhere on the site
const ICONS = {
  shuffle:
    "M17.65 6.35A7.958 7.958 0 0 0 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08A5.99 5.99 0 0 1 12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z",
  locked:
    "M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z",
  unlocked:
    "M12 17c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6h1.9c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm0 12H6V10h12v10z",
  share:
    "M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z",
  print:
    "M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z",
  drag: "M11 18c0 1.1-.9 2-2 2s-2-.9-2-2 .9-2 2-2 2 .9 2 2zm-2-8c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0-6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm6 4c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z",
  cart: "M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2M1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49A1.003 1.003 0 0 0 20 4H5.21l-.94-2zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2",
  clear:
    "M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z",
};

function Icon(props: { path: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      class="h-5 w-5"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={props.path} />
    </svg>
  );
}

export default function WeekMenuPage() {
  const menu = useStore($weekMenu);
  const plan = useStore($plan);
  const [recipes] = createResource(fetchRecipes);

  const bySlug = createMemo(
    () => new Map((recipes() ?? []).map((r) => [r.slug, r])),
  );
  const pool = createMemo(() => candidates(recipes() ?? [], menu()));
  const tags = createMemo(() => tagCounts(recipes() ?? [], menu().triedOnly));
  // The tag search: accents and capitals don't count ("asia" finds asiática)
  const [tagQuery, setTagQuery] = createSignal("");
  const shownTags = createMemo(() => {
    const query = normalizeSearchText(tagQuery().trim());
    return query
      ? tags().filter((tag) => normalizeSearchText(tag.name).includes(query))
      : tags();
  });
  const menuPlan = createMemo(() => menuToPlan(menu()));
  const planned = () => Object.keys(menuPlan()).length;
  const meals = () => menu().slots.filter((slot) => slot.slug).length;
  const free = () => menu().slots.filter((slot) => !slot.locked).length;
  const inPlan = () => Object.keys(plan()).length;

  const setSlots = (slots: Slot[]) => updateWeekMenu({ slots });
  const setSlot = (index: number, change: Partial<Slot>) =>
    setSlots(
      menu().slots.map((slot, i) =>
        i === index ? { ...slot, ...change } : slot,
      ),
    );

  const toggleTag = (name: string) => {
    const current = menu().tags;
    updateWeekMenu({
      tags: current.includes(name)
        ? current.filter((t) => t !== name)
        : [...current, name],
    });
  };
  const generate = () => setSlots(generateSlots(pool(), menu().slots));
  const another = (index: number) =>
    setSlot(index, {
      slug: pickRecipe(
        pool(),
        menu().slots,
        index,
        Math.random,
        menu().slots[index].slug,
      ),
    });

  // ---- Moving a meal to another day or meal ----
  // Drag the handle (mouse or finger, through pointer events: the browser's
  // own drag and drop doesn't work with touch), or tap it and then tap
  // "Mover aquí" on the target. A planned target swaps with it.
  const [moving, setMoving] = createSignal<number | null>(null);
  const [dragging, setDragging] = createSignal(false);
  const [over, setOver] = createSignal<number | null>(null);
  const [ghost, setGhost] = createSignal<{ x: number; y: number } | null>(null);
  let press: { x: number; y: number; index: number } | null = null;
  let lastY = 0;
  let scroller: number | undefined;

  const moveTo = (to: number) => {
    const from = moving();
    if (from !== null) setSlots(moveSlot(menu().slots, from, to));
    endMove();
  };
  const endMove = () => {
    press = null;
    setMoving(null);
    setDragging(false);
    setOver(null);
    setGhost(null);
    window.clearInterval(scroller);
  };
  const slotAt = (x: number, y: number): number | null => {
    const el = document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>("[data-slot]");
    if (!el) return null;
    // Pinned meals stay: nothing can be dropped on them
    const index = Number(el.dataset.slot);
    return menu().slots[index]?.locked ? null : index;
  };
  const onHandleDown = (e: PointerEvent, index: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    // Keeps the moves coming to the handle while the finger leaves it
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser no longer tracks: moves still arrive
    }
    press = { x: e.clientX, y: e.clientY, index };
  };
  const onHandleMove = (e: PointerEvent) => {
    if (!press) return;
    if (!dragging()) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) return;
      setMoving(press.index);
      setDragging(true);
      // Near the top or bottom edge the page scrolls, finger still or not
      scroller = window.setInterval(() => {
        if (lastY < 80) window.scrollBy(0, -14);
        else if (lastY > window.innerHeight - 120) window.scrollBy(0, 14);
      }, 30);
    }
    lastY = e.clientY;
    setGhost({ x: e.clientX, y: e.clientY });
    setOver(slotAt(e.clientX, e.clientY));
  };
  const onHandleUp = (index: number) => {
    if (!press) return;
    if (dragging()) {
      const to = over();
      if (to !== null) moveTo(to);
      else endMove();
    } else {
      // A tap: pick it to move with "Mover aquí" (a second tap cancels)
      const picked = moving() === index ? null : index;
      press = null;
      setMoving(picked);
    }
  };
  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") endMove();
    };
    document.addEventListener("keydown", onKey);
    onCleanup(() => {
      document.removeEventListener("keydown", onKey);
      window.clearInterval(scroller);
    });
  });

  // As a picture, for Telegram and the like: the share sheet where the
  // browser can share files (phones), else a download
  const [sharing, setSharing] = createSignal(false);
  const shareImage = async () => {
    setSharing(true);
    try {
      const days = DAYS.map((day, d) => ({
        day,
        meals: MEALS.map((meal, m) => {
          const slug = menu().slots[d * MEALS.length + m]?.slug;
          const r = slug ? bySlug().get(slug) : undefined;
          return { meal, title: r?.title ?? null, minutes: r?.cooking_time };
        }),
      }));
      const people = menu().people;
      const blob = await weekMenuImage(
        days,
        `Comida y cena · ${people} ${people === 1 ? "comensal" : "comensales"}`,
        location.host,
      );
      const file = new File([blob], "menu-semanal.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Menú semanal" });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        showToast("Imagen descargada: menu-semanal.png");
      }
    } catch (error) {
      // Closing the share sheet is not an error
      if ((error as Error).name !== "AbortError")
        showToast("No se ha podido crear la imagen", "error");
    } finally {
      setSharing(false);
    }
  };

  const goToPlan = (replace: boolean) => {
    setPlan(replace ? menuPlan() : addMenuToPlan(plan(), menuPlan()));
    showToastAfterNavigation(
      replace ? "Plan sustituido por el menú" : "Menú añadido al plan",
    );
    window.location.href = "/plan";
  };

  return (
    <div class="mx-auto px-4 py-6 pb-32 recipe-text xl:w-[75%] print:w-full print:p-0">
      <Switch>
        <Match when={recipes.error}>
          <p class="errors" role="alert">
            No se han podido cargar las recetas. Recarga la página para volver a
            intentarlo.
          </p>
        </Match>
        <Match when={recipes.loading}>
          <WeekMenuSkeleton />
        </Match>
        <Match when={recipes()}>
          <h1 class="mb-2 text-3xl font-bold text-primary">Menú semanal</h1>
          {/* The buttons in a row under the title, as on the plan and recipe pages */}
          <div class="mb-4 flex flex-wrap items-center gap-2 recipe-text [--recipe-text-scale:1] print:hidden">
            <HomeLink />
            <a href="/plan" class="toolbar-button">
              <Icon path={ICONS.cart} />
              <span>
                Ver plan
                <Show when={inPlan() > 0}> ({inPlan()})</Show>
              </span>
            </a>

            <button
              type="button"
              class="toolbar-button"
              disabled={meals() === 0}
              title={
                meals() === 0
                  ? "Genera el menú para imprimirlo"
                  : "Imprime la semana"
              }
              onClick={() => window.print()}
            >
              <Icon path={ICONS.print} />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              class="toolbar-button"
              disabled={meals() === 0 || sharing()}
              title={
                meals() === 0
                  ? "Genera el menú para compartirlo"
                  : "Comparte la semana como imagen (Telegram, WhatsApp…)"
              }
              onClick={shareImage}
            >
              <Icon path={ICONS.share} />
              <span>Compartir</span>
            </button>
            <TextSizeControl />
          </div>
          <p class="mb-3 hidden print:block">
            Comida y cena · {menu().people}{" "}
            {menu().people === 1 ? "comensal" : "comensales"}
          </p>
          <p class="mb-5 text-primary/80 print:hidden">
            Elige las etiquetas que quieres y genera comida y cena para la
            semana; luego añádelo al plan para la lista de la compra.
          </p>

          {/* From lg up the choices are a sidebar beside the week, sticky
              and scrolling on their own; on phones they stay on top */}
          <div class="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6 xl:grid-cols-[23rem_minmax(0,1fr)] 2xl:grid-cols-[26rem_minmax(0,1fr)] print:block">
            {/* The choices */}
            <section
              aria-label="Opciones del menú"
              class="mb-6 rounded-xl border-2 border-secondary-dark/40 bg-white px-4 py-4 shadow-sm sm:px-6 lg:sticky lg:top-4 lg:mb-0 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:px-4 print:hidden"
            >
              <div class="flex flex-wrap items-baseline justify-between gap-2">
                <h2 class="text-lg font-semibold">Etiquetas permitidas</h2>
                <p class="text-sm text-primary/75" role="status">
                  {menu().tags.length === 0
                    ? `Todas las recetas: ${pool().length}`
                    : `${pool().length} ${pool().length === 1 ? "receta" : "recetas"} con alguna de ellas`}
                </p>
              </div>
              {/* The chosen ones stay in view however long the list below */}
              <Show when={menu().tags.length > 0}>
                <div class="mt-2 flex flex-wrap items-center gap-2">
                  <span class="text-sm font-semibold">Elegidas:</span>
                  <For each={menu().tags}>
                    {(name) => (
                      <span class="tag-rounded">
                        {name}
                        <button
                          type="button"
                          class="tag-remove cursor-pointer border-0! bg-transparent p-0!"
                          aria-label={`Quitar ${name}`}
                          onClick={() => toggleTag(name)}
                        >
                          ×
                        </button>
                      </span>
                    )}
                  </For>
                </div>
              </Show>
              <div class="relative mt-3">
                <input
                  id="week-tag-search"
                  type="search"
                  class="w-full rounded-md border border-gray-500 bg-white px-3 py-2 pr-10 text-base"
                  placeholder="Buscar etiqueta…"
                  aria-label="Buscar etiqueta"
                  autocomplete="off"
                  value={tagQuery()}
                  onInput={(e) => setTagQuery(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    // Enter with a single match picks it
                    if (e.key === "Enter" && shownTags().length === 1) {
                      e.preventDefault();
                      if (!menu().tags.includes(shownTags()[0].name))
                        toggleTag(shownTags()[0].name);
                      setTagQuery("");
                    }
                  }}
                />
                <Show when={tagQuery()}>
                  <button
                    type="button"
                    class="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-0! bg-gray-200 p-0! text-lg text-gray-600"
                    aria-label="Borrar la búsqueda"
                    onClick={() => setTagQuery("")}
                  >
                    ×
                  </button>
                </Show>
              </div>
              <div class="-mx-1.5 mt-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto px-1.5 py-2 lg:max-h-72">
                <Show when={shownTags().length === 0}>
                  <p class="text-sm text-primary/70">
                    Ninguna etiqueta contiene «{tagQuery().trim()}».
                  </p>
                </Show>
                <For each={shownTags()}>
                  {(tag) => {
                    const on = () => menu().tags.includes(tag.name);
                    return (
                      <button
                        type="button"
                        aria-pressed={on()}
                        onClick={() => toggleTag(tag.name)}
                        class={`cursor-pointer rounded-full border-2! px-3! py-1! text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-accent ${on() ? "border-secondary-dark! bg-secondary-dark font-semibold text-primary" : "border-secondary-dark/60! bg-white text-primary hover:bg-secondary-soft"}`}
                      >
                        {tag.name}{" "}
                        <span
                          class={on() ? "text-primary/70" : "text-primary/60"}
                        >
                          {tag.count}
                        </span>
                      </button>
                    );
                  }}
                </For>
              </div>

              <div class="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3">
                <label class="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    class="checkbox"
                    checked={menu().triedOnly}
                    onChange={(e) =>
                      updateWeekMenu({ triedOnly: e.currentTarget.checked })
                    }
                  />
                  Solo cocinadas
                </label>
                <div class="flex items-center gap-3">
                  <span id="people-label">Comensales</span>
                  <button
                    type="button"
                    class={STEP_BUTTON}
                    aria-label="Menos comensales"
                    disabled={menu().people <= MIN_SERVINGS}
                    onClick={() =>
                      updateWeekMenu({
                        people: clampServings(menu().people - 1),
                      })
                    }
                  >
                    −
                  </button>
                  <span
                    class="w-6 text-center text-lg font-semibold"
                    aria-labelledby="people-label"
                    aria-live="polite"
                  >
                    {menu().people}
                  </span>
                  <button
                    type="button"
                    class={STEP_BUTTON}
                    aria-label="Más comensales"
                    disabled={menu().people >= MAX_SERVINGS}
                    onClick={() =>
                      updateWeekMenu({
                        people: clampServings(menu().people + 1),
                      })
                    }
                  >
                    +
                  </button>
                </div>
                <div class="flex flex-wrap gap-2 sm:ml-auto">
                  <Show when={meals() > 0}>
                    <button
                      type="button"
                      class="toolbar-button"
                      onClick={() => setSlots(emptySlots())}
                    >
                      Vaciar menú
                    </button>
                  </Show>
                  <button
                    type="button"
                    class="toolbar-button-primary"
                    disabled={pool().length === 0 || free() === 0}
                    onClick={generate}
                  >
                    {meals() > 0 ? "Generar de nuevo" : "Generar menú"}
                  </button>
                </div>
              </div>
              <Show when={pool().length === 0}>
                <p class="mt-3 text-sm font-semibold" role="alert">
                  Ninguna receta tiene esas etiquetas: elige otras.
                </p>
              </Show>
              <Show when={pool().length > 0 && pool().length < free()}>
                <p class="mt-3 text-sm text-primary/80">
                  Solo hay {pool().length}{" "}
                  {pool().length === 1 ? "receta" : "recetas"} para {free()}{" "}
                  comidas: algunas se repetirán.
                </p>
              </Show>
              <Show when={meals() > 0}>
                <p class="mt-3 text-sm text-primary/70">
                  «Generar de nuevo» mantiene las comidas fijadas con el
                  candado.
                </p>
              </Show>
            </section>

            <div class="@container min-w-0">
              <Show when={moving() !== null && !dragging()}>
                <p
                  class="sticky top-0 z-30 -mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-primary bg-secondary-soft px-4 py-2 font-semibold print:hidden"
                  role="status"
                >
                  <span>
                    Elige dónde mover (si hay receta, se intercambian) «
                    {bySlug().get(menu().slots[moving()!]?.slug ?? "")?.title}»
                  </span>
                  <button
                    type="button"
                    class="toolbar-button"
                    onClick={endMove}
                  >
                    Cancelar
                  </button>
                </p>
              </Show>
              <Show when={dragging() && ghost()}>
                {(at) => (
                  <div
                    class="pointer-events-none fixed z-50 max-w-60 -translate-x-1/2 -translate-y-full rounded-lg border-2 border-primary bg-white px-3 py-1.5 font-medium shadow-lg"
                    style={{ left: `${at().x}px`, top: `${at().y - 12}px` }}
                    aria-hidden="true"
                  >
                    {bySlug().get(menu().slots[moving()!]?.slug ?? "")?.title}
                  </div>
                )}
              </Show>

              {/* The week */}
              <ol class="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @6xl:grid-cols-3 print:grid-cols-2 print:gap-3">
                <For each={[...DAYS]}>
                  {(day, d) => (
                    <li class="break-inside-avoid rounded-xl border-2 border-secondary-dark/40 bg-white px-4 py-3 shadow-sm print:border-gray-400 print:py-2 print:shadow-none">
                      <h2 class="mb-1 font-semibold">{day}</h2>
                      <For each={[...MEALS]}>
                        {(meal, m) => {
                          const index = () => d() * MEALS.length + m();
                          const slot = () => menu().slots[index()];
                          const recipe = () => {
                            const slug = slot().slug;
                            return slug ? bySlug().get(slug) : undefined;
                          };
                          const where = `${day.toLowerCase()}, ${meal.toLowerCase()}`;
                          return (
                            <div
                              data-slot={index()}
                              class={`-mx-2 flex flex-wrap items-center gap-1 rounded-lg border-t border-secondary-dark/20 px-2 py-1.5 first-of-type:border-t-0 ${
                                moving() === index()
                                  ? "bg-secondary-soft"
                                  : over() === index() && dragging()
                                    ? "bg-secondary outline-2 outline-primary outline-dashed"
                                    : ""
                              }`}
                            >
                              {/* Drag handle: no page scroll from it (touch-none) */}
                              <button
                                type="button"
                                class={`flex h-9 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md border-0! bg-transparent p-0! text-primary/60 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary-accent disabled:invisible print:hidden ${moving() === index() ? "text-primary" : ""}`}
                                aria-label={`Mover (${where})`}
                                aria-pressed={moving() === index()}
                                title="Arrastra a otro día o comida, o toca y elige dónde"
                                disabled={!slot().slug}
                                onPointerDown={(e) => onHandleDown(e, index())}
                                onPointerMove={onHandleMove}
                                onPointerUp={() => onHandleUp(index())}
                                onPointerCancel={endMove}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    setMoving(
                                      moving() === index() ? null : index(),
                                    );
                                  }
                                }}
                              >
                                <Icon path={ICONS.drag} />
                              </button>
                              <span class="w-[4.5em] shrink-0 pr-2 text-sm text-primary/75">
                                {meal}
                              </span>
                              <div class="min-w-[5.5em] flex-1">
                                <Show
                                  when={recipe()}
                                  fallback={
                                    <span class="text-primary/50 italic">
                                      {slot().slug
                                        ? "Receta ya no disponible"
                                        : "Sin planificar"}
                                    </span>
                                  }
                                >
                                  {(r) => (
                                    <a
                                      href={`/recipes/${r().slug}`}
                                      class="font-medium break-words hover:underline print:underline print:decoration-primary/40 print:underline-offset-2"
                                    >
                                      {r().title}
                                      <Show when={r().cooking_time}>
                                        <span class="ml-1 text-sm font-normal whitespace-nowrap text-primary/60">
                                          · {r().cooking_time} min
                                        </span>
                                      </Show>
                                    </a>
                                  )}
                                </Show>
                              </div>
                              <Show
                                when={
                                  moving() !== null &&
                                  !dragging() &&
                                  moving() !== index() &&
                                  !slot().locked
                                }
                                fallback={
                                  <div class="ml-auto flex shrink-0 gap-1">
                                    <button
                                      type="button"
                                      class={ICON_BUTTON}
                                      aria-label={`Otra receta (${where})`}
                                      title="Otra receta"
                                      disabled={
                                        slot().locked || pool().length === 0
                                      }
                                      onClick={() => another(index())}
                                    >
                                      <Icon path={ICONS.shuffle} />
                                    </button>
                                    <button
                                      type="button"
                                      class={`${ICON_BUTTON} ${slot().locked ? "bg-secondary-soft" : ""}`}
                                      aria-label={`Fijar (${where})`}
                                      title={
                                        slot().locked
                                          ? "Fijada: no cambia al generar"
                                          : "Fijar"
                                      }
                                      aria-pressed={slot().locked}
                                      disabled={!slot().slug}
                                      onClick={() =>
                                        setSlot(index(), {
                                          locked: !slot().locked,
                                        })
                                      }
                                    >
                                      <Icon
                                        path={
                                          slot().locked
                                            ? ICONS.locked
                                            : ICONS.unlocked
                                        }
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      class={ICON_BUTTON}
                                      aria-label={`Quitar (${where})`}
                                      title="Quitar"
                                      disabled={!slot().slug}
                                      onClick={() =>
                                        setSlot(index(), {
                                          slug: null,
                                          locked: false,
                                        })
                                      }
                                    >
                                      <Icon path={ICONS.clear} />
                                    </button>
                                  </div>
                                }
                              >
                                <button
                                  type="button"
                                  class="toolbar-button-primary shrink-0 px-3! py-1! text-sm print:hidden"
                                  aria-label={`Mover aquí (${where})`}
                                  onClick={() => moveTo(index())}
                                >
                                  Mover aquí
                                </button>
                              </Show>
                            </div>
                          );
                        }}
                      </For>
                    </li>
                  )}
                </For>
              </ol>
            </div>
          </div>

          {/* Into the plan, for the shopping list; and the plan itself,
              to look at it without changing it */}
          <Show when={planned() > 0 || inPlan() > 0}>
            <div class="fixed inset-x-0 bottom-0 z-40 border-t-2 border-primary bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.1)] print:hidden">
              <div class="mx-auto flex flex-wrap items-center justify-between gap-3 xl:w-[75%]">
                <p class="font-semibold text-primary">
                  <Show when={planned() > 0} fallback={<span>Menú vacío</span>}>
                    {meals()} {meals() === 1 ? "comida" : "comidas"} ·{" "}
                    {planned()} {planned() === 1 ? "receta" : "recetas"}
                  </Show>
                  <Show when={inPlan() > 0}>
                    <span class="block text-sm font-normal text-primary/75">
                      El plan ya tiene {inPlan()}{" "}
                      {inPlan() === 1 ? "receta" : "recetas"}
                    </span>
                  </Show>
                </p>
                <div class="flex flex-wrap gap-2">
                  <Show when={inPlan() > 0}>
                    <a href="/plan" class="toolbar-button">
                      Ver plan ({inPlan()})
                    </a>
                  </Show>
                  <Show when={planned() > 0}>
                    <Show when={inPlan() > 0}>
                      <button
                        type="button"
                        class="toolbar-button"
                        onClick={() => goToPlan(true)}
                        title={`Quita las ${inPlan()} recetas que ya hay en el plan`}
                      >
                        Sustituir el plan
                      </button>
                    </Show>
                    <button
                      type="button"
                      class="toolbar-button-primary"
                      onClick={() => goToPlan(false)}
                    >
                      <span>Añadir al plan</span>
                      <span aria-hidden="true">→</span>
                    </button>
                  </Show>
                </div>
              </div>
            </div>
          </Show>
        </Match>
      </Switch>
    </div>
  );
}
