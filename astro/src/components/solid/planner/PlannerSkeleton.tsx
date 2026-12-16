import { For, Show } from "solid-js";

const BAR = "rounded-full bg-secondary-dark/25 motion-safe:animate-pulse";

function Pills(props: { widths: string[] }) {
  return (
    <div class="flex flex-wrap gap-2" aria-hidden="true">
      <For each={props.widths}>
        {(width) => <div class={`h-9 ${width} ${BAR}`} />}
      </For>
    </div>
  );
}

/** Step 1: the recipe cards */
function PlanStep() {
  return (
    <>
      <h1 class="text-3xl font-bold text-primary">Plan</h1>
      <div class="-mx-4 mb-4 border-b-2 border-secondary-dark/40 px-4 pt-2 pb-3">
        <Pills widths={["w-24", "w-36", "w-32", "w-24", "w-56"]} />
      </div>
      <ul
        class="grid items-start gap-4 @4xl:grid-cols-2 @7xl:grid-cols-3"
        aria-hidden="true"
      >
        <For each={[0, 1, 2, 3]}>
          {() => (
            <li class="flex flex-col gap-3 rounded-lg border-2 border-secondary-dark/40 bg-white p-4 shadow-sm">
              <div class={`h-6 w-2/3 ${BAR}`} />
              <div class={`h-9 w-40 ${BAR}`} />
              <div class={`h-5 w-32 ${BAR}`} />
            </li>
          )}
        </For>
      </ul>
    </>
  );
}

/** Step 2: the shopping list */
function ListStep() {
  return (
    <>
      <div class="mb-3">
        <h1 class="text-3xl font-bold text-primary">Lista de la compra</h1>
        <div class="mt-2">
          <Pills widths={["w-24", "w-36", "w-24"]} />
        </div>
      </div>
      <div class={`mb-6 h-5 w-3/4 ${BAR}`} aria-hidden="true" />
      <div
        class="rounded-lg border-2 border-secondary-dark/40 bg-white"
        aria-hidden="true"
      >
        <div class="flex items-center justify-between gap-3 border-b-2 border-secondary-dark/40 p-4">
          <div class={`h-5 w-1/2 ${BAR}`} />
          <div class={`h-9 w-28 ${BAR}`} />
        </div>
        <ul class="gap-x-8 @4xl:columns-2 @4xl:[column-rule:2px_dotted_color-mix(in_oklab,var(--color-secondary-dark)_60%,transparent)] [&>li]:border-b [&>li]:border-secondary-dark/40">
          <For each={["w-1/2", "w-2/3", "w-2/5", "w-3/5", "w-1/2", "w-2/3"]}>
            {(width) => (
              <li class="flex break-inside-avoid items-center gap-3 px-4 py-4">
                <div class="h-5 w-5 shrink-0 rounded-sm bg-secondary-dark/25 motion-safe:animate-pulse" />
                <div class={`h-5 ${width} ${BAR}`} />
              </li>
            )}
          </For>
        </ul>
      </div>
    </>
  );
}

/**
 * The planner's layout with grey bars, until there is something to show.
 * plan.astro renders it as the client:only island's fallback, where the step
 * isn't known (the page has no script yet): both are there, and CSS shows the
 * list when the address ends in #lista (`:target`, on the wrapper's id).
 * PlannerPage shows it with `step` while /planner-data.json loads.
 */
export default function PlannerSkeleton(props: { step?: "plan" | "list" }) {
  return (
    <div id={props.step ? undefined : "lista"} class="group" aria-busy="true">
      <p class="sr-only" role="status">
        Cargando el plan…
      </p>
      <Show
        when={props.step}
        fallback={
          <>
            <div class="group-target:hidden">
              <PlanStep />
            </div>
            <div class="hidden group-target:block">
              <ListStep />
            </div>
          </>
        }
      >
        {(step) => (step() === "list" ? <ListStep /> : <PlanStep />)}
      </Show>
    </div>
  );
}
