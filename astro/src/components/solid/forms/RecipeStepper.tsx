import { For } from "solid-js";

export type StepperStep = { label: string };

/**
 * The new-recipe steps: done ones with a check, the current one filled,
 * the rest outlined. current is 0-based; current === steps.length means all
 * done.
 */
export default function RecipeStepper(props: {
  steps: StepperStep[];
  current: number;
}) {
  return (
    <nav aria-label="Pasos" class="px-5 pt-5 pb-5 md:px-8 md:pt-6 md:pb-6">
      <ol class="flex items-center">
        <For each={props.steps}>
          {(step, i) => {
            const done = () => i() < props.current;
            const current = () => i() === props.current;
            return (
              <li
                class="flex items-center"
                classList={{ "flex-1": i() < props.steps.length - 1 }}
                aria-current={current() ? "step" : undefined}
              >
                <span
                  class="flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors duration-300"
                  classList={{
                    "border-primary bg-primary text-white": done() || current(),
                    "border-secondary-dark/40 text-gray-500":
                      !done() && !current(),
                  }}
                >
                  {done() ? (
                    <svg
                      viewBox="0 0 16 16"
                      class="size-4"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3.5 8.5l3 3 6-7" />
                    </svg>
                  ) : (
                    i() + 1
                  )}
                </span>
                <span
                  class="ml-2 text-sm whitespace-nowrap"
                  classList={{
                    "font-bold text-primary": current(),
                    "text-gray-600": !current(),
                    // Narrow phones: only the current step's name
                    "hidden sm:inline": !current(),
                  }}
                >
                  {step.label}
                  {done() && <span class="sr-only"> (hecho)</span>}
                </span>
                {i() < props.steps.length - 1 && (
                  <span
                    class="mx-3 h-0.5 flex-1 rounded-full transition-colors duration-300"
                    classList={{
                      "bg-primary": done(),
                      "bg-secondary-dark/30": !done(),
                    }}
                    aria-hidden="true"
                  />
                )}
              </li>
            );
          }}
        </For>
      </ol>
    </nav>
  );
}
