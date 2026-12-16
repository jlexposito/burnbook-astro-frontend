import { For } from "solid-js";

import { DAYS, MEALS } from "@utils/weekMenu";

/**
 * The week menu's layout with grey bars instead of recipes, until there is
 * something to show. semana.astro renders it as the client:only island's
 * fallback (in the HTML, so the page isn't empty while the script loads), and
 * WeekMenuPage shows it while /planner-data.json loads. No buttons: nothing in
 * it works yet.
 */
export default function WeekMenuSkeleton() {
  const bar = "rounded-full bg-secondary-dark/25 motion-safe:animate-pulse";
  return (
    <div aria-busy="true">
      <h1 class="mb-2 text-3xl font-bold text-primary">Menú semanal</h1>
      <div class="mb-4 flex flex-wrap gap-2" aria-hidden="true">
        <For each={["w-24", "w-28", "w-28", "w-32", "w-20"]}>
          {(width) => <div class={`h-9 ${width} ${bar}`} />}
        </For>
      </div>
      <p class="mb-5 text-primary/80">
        Elige las etiquetas que quieres y genera comida y cena para la semana;
        luego añádelo al plan para la lista de la compra.
      </p>
      <p class="sr-only" role="status">
        Cargando las recetas…
      </p>
      <div
        class="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-6 xl:grid-cols-[23rem_minmax(0,1fr)] 2xl:grid-cols-[26rem_minmax(0,1fr)]"
        aria-hidden="true"
      >
        <div class="mb-6 rounded-xl border-2 border-secondary-dark/40 bg-white px-4 py-4 shadow-sm sm:px-6 lg:mb-0 lg:px-4">
          <h2 class="mb-3 text-lg font-semibold">Etiquetas permitidas</h2>
          <div class="mb-4 h-10 rounded-md bg-secondary-dark/15 motion-safe:animate-pulse" />
          <div class="flex flex-wrap gap-2">
            <For each={["w-20", "w-24", "w-16", "w-28", "w-20", "w-24"]}>
              {(width) => <div class={`h-8 ${width} ${bar}`} />}
            </For>
          </div>
        </div>
        <div class="@container min-w-0">
          <ol class="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @6xl:grid-cols-3">
            <For each={[...DAYS]}>
              {(day) => (
                <li class="rounded-xl border-2 border-secondary-dark/40 bg-white px-4 py-3 shadow-sm">
                  <h2 class="mb-1 font-semibold">{day}</h2>
                  <For each={[...MEALS]}>
                    {(meal) => (
                      <div class="flex items-center gap-3 border-t border-secondary-dark/20 py-2.5 first-of-type:border-t-0">
                        <span class="w-16 shrink-0 text-sm text-primary/70">
                          {meal}
                        </span>
                        <div class={`h-4 flex-1 ${bar}`} />
                      </div>
                    )}
                  </For>
                </li>
              )}
            </For>
          </ol>
        </div>
      </div>
    </div>
  );
}
