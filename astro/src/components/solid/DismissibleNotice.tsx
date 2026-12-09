import { createSignal, onCleanup, Show, type JSX } from "solid-js";
import { twMerge } from "tailwind-merge";

const FADE_MS = 300;

/** A message with a ✕ button that fades it out and removes it. */
export default function DismissibleNotice(props: {
  class?: string;
  children: JSX.Element;
}) {
  const [closing, setClosing] = createSignal(false);
  const [closed, setClosed] = createSignal(false);
  let timer: number | undefined;
  onCleanup(() => window.clearTimeout(timer));

  const close = () => {
    setClosing(true);
    // Removed after the fade (a timer, as reduced motion skips the transition)
    timer = window.setTimeout(() => setClosed(true), FADE_MS);
  };

  return (
    <Show when={!closed()}>
      <div
        class={twMerge(
          "mb-4 flex items-center gap-3 motion-safe:transition-opacity motion-safe:duration-300",
          props.class,
        )}
        classList={{ "opacity-0": closing() }}
      >
        <div class="grow">{props.children}</div>
        {/* The "!" beats the global button rule (border and padding) */}
        <button
          type="button"
          class="-my-0.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-0! p-0! opacity-70 transition hover:bg-current/10 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
          aria-label="Cerrar aviso"
          onClick={close}
        >
          <svg
            viewBox="0 0 16 16"
            class="size-3.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>
    </Show>
  );
}
