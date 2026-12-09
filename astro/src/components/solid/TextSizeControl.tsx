import { createSignal, onMount } from "solid-js";

import {
  applyTextScale,
  readTextScale,
  saveTextScale,
  stepTextScale,
  TEXT_SCALES,
} from "@utils/textScale";

// "A−" / "A+" for Solid pages (the planner), like TextSizeControl.astro on
// the recipe page and sharing its remembered size. The text it scales must
// be inside a `recipe-text` element; give the buttons' own container
// `recipe-text [--recipe-text-scale:1]` so they keep their size.
export default function TextSizeControl() {
  const [scale, setScale] = createSignal(1);

  onMount(() => {
    setScale(readTextScale());
    applyTextScale(scale());
  });

  const step = (direction: 1 | -1) => {
    setScale(stepTextScale(scale(), direction));
    saveTextScale(scale());
  };

  return (
    <div class="toolbar-group" role="group" aria-label="Tamaño del texto">
      <button
        type="button"
        class="toolbar-segment"
        aria-label="Reducir el texto"
        title="Reducir el texto"
        disabled={scale() === TEXT_SCALES[0]}
        onClick={() => step(-1)}
      >
        A−
      </button>
      <span class="h-5 w-0.5 bg-primary/40" aria-hidden="true" />
      <button
        type="button"
        class="toolbar-segment text-lg"
        aria-label="Aumentar el texto"
        title="Aumentar el texto"
        disabled={scale() === TEXT_SCALES[TEXT_SCALES.length - 1]}
        onClick={() => step(1)}
      >
        A+
      </button>
    </div>
  );
}
