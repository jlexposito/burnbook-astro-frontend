import { createSignal, For, onCleanup, onMount } from "solid-js";

// Shown in turn while Gemini imports the recipe
const PHRASES = [
  "Picando cebolla sin llorar…",
  "Contando los dientes de ajo…",
  "Precalentando el horno a 180 °C…",
  "Buscando la cucharilla que siempre falta…",
  "Probando la salsa (solo un poquito)…",
  "Pesando la harina al gramo…",
  "Discutiendo si la tortilla lleva cebolla…",
  "Convenciendo a Gemini de que no lleva piña…",
  "Fregando lo que he manchado…",
];
const PHRASE_MS = 2800;

/** The phrases in a new random order (Fisher–Yates), for each import. */
function shuffled(phrases: string[]): string[] {
  const result = [...phrases];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** A spinner with rotating (silly) phrases, for the import from a link. */
export default function ImportingIndicator() {
  const phrases = shuffled(PHRASES);
  const [index, setIndex] = createSignal(0);
  onMount(() => {
    const timer = window.setInterval(
      () => setIndex((i) => (i + 1) % phrases.length),
      PHRASE_MS,
    );
    onCleanup(() => window.clearInterval(timer));
  });

  return (
    <div class="flex flex-col items-center gap-4 py-8 text-center">
      <div
        class="h-12 w-12 rounded-full border-4 border-secondary-dark/20 border-t-primary motion-safe:animate-spin"
        aria-hidden="true"
      />
      <p role="status" class="font-bold">
        Importando la receta… Puede tardar hasta un minuto.
      </p>
      {/* Decorative: not announced, so screen readers hear the status once */}
      {/* Stacked in one grid cell: as tall as the longest, even when wrapped */}
      <p class="grid w-full text-gray-600" aria-hidden="true">
        <For each={phrases}>
          {(phrase, i) => (
            <span
              class="col-start-1 row-start-1 transition-opacity duration-500"
              classList={{ "opacity-0": i() !== index() }}
            >
              {phrase}
            </span>
          )}
        </For>
      </p>
    </div>
  );
}
