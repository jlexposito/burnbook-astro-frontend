// Recipe text size ("A−" / "A+" in the recipe toolbar and the planner). The
// chosen scale, shared by both, is
// kept in localStorage and set as --recipe-text-scale on <html> (see the
// recipe-text utility in global.css).

export const TEXT_SCALE_KEY = "recipeTextScale";
export const TEXT_SCALES = [0.875, 1, 1.125, 1.25, 1.5, 1.75] as const;
export const DEFAULT_TEXT_SCALE = 1;

/** A stored value as one of the scales; the default for anything else. */
export function parseTextScale(value: string | null | undefined): number {
  const scale = Number(value);
  return (TEXT_SCALES as readonly number[]).includes(scale)
    ? scale
    : DEFAULT_TEXT_SCALE;
}

/** The next scale up (+1) or down (−1), staying within the list. */
export function stepTextScale(current: number, direction: 1 | -1): number {
  const scales = TEXT_SCALES as readonly number[];
  const index = scales.indexOf(parseTextScale(String(current)));
  const next = Math.min(scales.length - 1, Math.max(0, index + direction));
  return scales[next];
}

/** The scale chosen before (localStorage), or the default. */
export function readTextScale(): number {
  try {
    return parseTextScale(localStorage.getItem(TEXT_SCALE_KEY));
  } catch {
    return DEFAULT_TEXT_SCALE;
  }
}

/** Remembers the scale and applies it to the page. */
export function saveTextScale(scale: number) {
  try {
    localStorage.setItem(TEXT_SCALE_KEY, String(scale));
  } catch {
    // Private mode without storage: the size just isn't remembered
  }
  applyTextScale(scale);
}

/** Sets --recipe-text-scale on <html>, which the recipe-text utility uses. */
export function applyTextScale(scale: number) {
  document.documentElement.style.setProperty(
    "--recipe-text-scale",
    String(scale),
  );
}
