import { createSignal, For, onMount } from "solid-js";

import { dismissToast, toasts, type Toast } from "@utils/toasts";

function ToastCard(props: { toast: Toast }) {
  // Starts hidden and slides in on the next frame
  const [entered, setEntered] = createSignal(false);
  onMount(() => requestAnimationFrame(() => setEntered(true)));
  const error = () => props.toast.kind === "error";

  return (
    <div
      role={error() ? "alert" : "status"}
      class="pointer-events-auto flex w-full items-start gap-3 rounded-lg border-l-4 bg-white px-4 py-3 shadow-lg ring-1 ring-black/5 motion-safe:transition motion-safe:duration-300 sm:w-96"
      classList={{
        "border-red-500 text-red-800": error(),
        "border-green-600 text-green-900": !error(),
        "translate-y-2 opacity-0": !entered() || props.toast.closing,
      }}
    >
      <span
        class="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-white"
        classList={{ "bg-red-500": error(), "bg-green-600": !error() }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 16 16"
          class="size-3"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          {error() ? (
            <path d="M8 4v5M8 12h.01" />
          ) : (
            <path d="M3.5 8.5l3 3 6-7" />
          )}
        </svg>
      </span>
      <p class="grow text-sm leading-snug">{props.toast.text}</p>
      {/* The "!" beats the global button rule (border and padding) */}
      <button
        type="button"
        class="-my-0.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-0! p-0! opacity-60 transition hover:bg-current/10 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none"
        aria-label="Cerrar aviso"
        onClick={() => dismissToast(props.toast.id)}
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
  );
}

/** The toasts, stacked in the bottom-left corner (full width on phones). */
export default function Toaster() {
  return (
    <div class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-start gap-2 sm:right-auto sm:bottom-6 sm:left-6 print:hidden">
      <For each={toasts()}>{(toast) => <ToastCard toast={toast} />}</For>
    </div>
  );
}
