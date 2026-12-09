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
          "mb-4 flex items-start gap-3 motion-safe:transition-opacity motion-safe:duration-300",
          props.class,
        )}
        classList={{ "opacity-0": closing() }}
      >
        <div class="grow">{props.children}</div>
        <button
          type="button"
          class="-my-1 shrink-0 rounded-sm px-1 text-lg leading-none opacity-70 hover:opacity-100"
          aria-label="Cerrar aviso"
          onClick={close}
        >
          ✕
        </button>
      </div>
    </Show>
  );
}
