import { createSignal, onMount, Show } from "solid-js";

import { geminiMock } from "@utils/mockGemini";

/**
 * Dev server with ?mock: says that nothing on the page reaches the API.
 * Loaded only in dev (see NewRecipeFlow), so production builds leave it out.
 */
export default function MockBanner() {
  // Read after mounting: the server-rendered HTML can't know the address
  const [mode, setMode] = createSignal<string | null>(null);
  onMount(() => {
    if (!geminiMock()) return;
    // As typed in the address: "?mock" alone is the default (import succeeds)
    const value = new URLSearchParams(window.location.search).get("mock");
    setMode(value ? `?mock=${value}` : "?mock");
  });

  return (
    <Show when={mode()}>
      <p class="mx-5 mt-5 rounded-sm border border-amber-500 bg-amber-50 px-4 py-3 text-amber-900 md:mx-8">
        <strong>Modo de prueba</strong> (<code>{mode()}</code>): no se llama a
        la API ni a Gemini. Las respuestas son inventadas y «Guardar» no guarda
        nada (lo que se enviaría sale en la consola).
      </p>
    </Show>
  );
}
