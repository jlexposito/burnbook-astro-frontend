import type { RecipeIngredient } from "@utils/interfaces";

// Units written as words, [one, more than one]
const UNIT_WORDS: Record<string, [string, string]> = {
  cup: ["taza", "tazas"],
  tablespoon: ["cucharada", "cucharadas"],
  teaspoon: ["cucharadita", "cucharaditas"],
};

/**
 * A unit as shown after a quantity: "taza" for one or less ("1/2 taza"),
 * "tazas" for more ("1 1/2 tazas", "2-3 tazas"), "taza(s)" when the quantity
 * is text ("unas"). Counted items ("unit") have none; "gr", "ml"… stay as they are.
 */
export function unitLabel(unit: string, quantity: string): string {
  if (unit === "unit") return "";
  const words = UNIT_WORDS[unit];
  if (!words) return unit;
  const parsed = parseQuantity(quantity);
  if (!parsed) return `${words[0]}(s)`;
  return parsed.max > 1 ? words[1] : words[0];
}

/** The unit before the name: "2 cucharadas de aceite" */
function translateUnit(unit: string, quantity: string): string {
  const label = unitLabel(unit, quantity);
  return UNIT_WORDS[unit] ? `${label} de` : label;
}

// The words a measure ends with: "diente de", "zumo de medio", "parte blanca de la"
const BEFORE_END = /\b(de|del|de la|de las|de los|medio|media)$/i;

/**
 * Where a line's prefix goes around the ingredient name (the API's
 * `split_prefix` applies the same rule): measure words ending in "de" go
 * before ("dientes de" → "dientes de ajo"), anything else after ("picado" →
 * "ajo picado"), and "dientes de, picados" gives both.
 */
export function splitPrefix(prefix = ""): { before: string; after: string } {
  const text = prefix.replace(/\s+/g, " ").trim();
  if (!text || /^de\b/i.test(text)) return { before: "", after: text };
  const comma = text.indexOf(",");
  const head = (comma < 0 ? text : text.slice(0, comma)).trim();
  if (!BEFORE_END.test(head)) return { before: "", after: text };
  return {
    before: head,
    after: comma < 0 ? "" : text.slice(comma + 1).trim(),
  };
}

// ---- Plurals ----
// Ingredient names are stored in the singular ("cebolla", "pimiento rojo");
// a line counting more than one unit shows the plural ("2 cebollas").

// Adjectives that agree with the noun: "pimientos rojos", "cebollas blancas".
// Other words after the noun stay as they are ("tomates cherry", "setas ostra").
const AGREEING = new Set(
  (
    "rojo roja verde amarillo amarilla blanco blanca negro negra morado morada " +
    "marrón dulce picante grande pequeño pequeña mediano mediana seco seca " +
    "fresco fresca maduro madura entero entera tierno tierna cocido cocida " +
    "crudo cruda plano plana romano romana"
  ).split(" "),
);
// Participles agree too: "cebollas encurtidas", "tomates pelados"
const agrees = (word: string) =>
  AGREEING.has(word) || /^\p{L}+(ad|id)[oa]$/u.test(word);
const STRESSED_END: Record<string, string> = {
  á: "a",
  é: "e",
  í: "i",
  ó: "o",
  ú: "u",
};

/** Spanish plural of one lowercase word: "cebolla" → "cebollas", "limón" → "limones". */
export function pluralWord(word: string): string {
  if (!/^\p{L}+$/u.test(word) || /[sxy]$/.test(word)) return word;
  if (word.endsWith("z")) return `${word.slice(0, -1)}ces`;
  if (/[aeiouáéó]$/.test(word)) return `${word}s`;
  if (/[íú]$/.test(word)) return `${word}s`;
  // Spanish words end only in these consonants; others are foreign ("pak choi")
  if (!/[lnrdj]$/.test(word)) return word;
  // A consonant: drop the accent of a stressed last syllable ("calabacín" → "calabacines")
  const accented = word.match(/([áéíóú])([nls])$/);
  const stem = accented
    ? word.slice(0, -2) + STRESSED_END[accented[1]] + accented[2]
    : word;
  return `${stem}es`;
}

/**
 * The plural of an ingredient name: the first word and the adjectives that
 * follow it ("pimiento rojo" → "pimientos rojos", "hoja de laurel" → "hojas
 * de laurel", "tomate cherry" → "tomates cherry").
 */
export function pluralize(name: string): string {
  const words = name.split(" ");
  // Already plural, or a foreign name: "surimi sticks", "nori sheet"
  if (
    words.some(
      (w, i) => (i > 0 && w.endsWith("s")) || /[^aeiouáéíóúlnrdjzsxy]$/.test(w),
    )
  )
    return name;
  return words
    .map((word, index) =>
      index === 0 || (agrees(word) && words.slice(1, index).every(agrees))
        ? pluralWord(word)
        : word,
    )
    .join(" ");
}

/** "ajo" with prefix "dientes de, picados" → "dientes de ajo picados" */
export function ingredientName(
  ingredient?: {
    name?: string;
    prefix?: string;
  },
  plural = false,
): string {
  const { before, after } = splitPrefix(ingredient?.prefix);
  let name = ingredient?.name?.trim().toLowerCase() ?? "";
  // "2 dientes de ajo": the measure is what's counted, not the ingredient
  if (plural && !before) name = pluralize(name);
  return [before, name, after].filter(Boolean).join(" ").toLowerCase();
}

/** Whether a quantity counts more than one ("2", "1 1/2", "2-3"), not "1" or "un puñado". */
function countsMany(quantity: string): boolean {
  return (parseQuantity(quantity)?.max ?? 0) > 1;
}

/** Exactly one ("1"), which a counted line leaves out: "cebolla", not "1 cebolla". */
function isOne(quantity: string): boolean {
  const parsed = parseQuantity(quantity);
  return parsed?.min === 1 && parsed.max === 1;
}

/**
 * Human-readable line for an ingredient, e.g. "2 cucharadas de aceite de oliva",
 * or "(opcional) 2 cucharadas de aceite de oliva" for an optional one.
 */
export function getIngredientText(recipeIngredient: RecipeIngredient): string {
  const text = ingredientText(recipeIngredient);
  return recipeIngredient?.optional ? `(opcional) ${text}` : text;
}

function ingredientText(recipeIngredient: RecipeIngredient): string {
  const quantity = recipeIngredient?.quantity || "1";
  const unit = recipeIngredient?.unit || "al_gusto";
  const name = ingredientName(
    recipeIngredient?.ingredient,
    unit === "unit" && countsMany(quantity),
  );
  if (unit === "al_gusto") return `${name} al gusto`;
  if (unit === "unit" && isOne(quantity)) return name;
  return [quantity, translateUnit(unit, quantity), name]
    .filter(Boolean)
    .join(" ");
}

// ---- Scaling quantities (servings) ----

export type NumberStyle = "decimal" | "slash" | "glyph";
type ParsedNumber = { value: number; style: NumberStyle };

const GLYPHS: Record<string, number> = {
  "⅛": 1 / 8,
  "¼": 1 / 4,
  "⅓": 1 / 3,
  "½": 1 / 2,
  "⅔": 2 / 3,
  "¾": 3 / 4,
};
const GLYPH_CLASS = `[${Object.keys(GLYPHS).join("")}]`;

// Fractions a cook can measure, as [value, "n/d", glyph]
const FRACTIONS: [number, string, string][] = [
  [1 / 8, "1/8", "⅛"],
  [1 / 4, "1/4", "¼"],
  [1 / 3, "1/3", "⅓"],
  [1 / 2, "1/2", "½"],
  [2 / 3, "2/3", "⅔"],
  [3 / 4, "3/4", "¾"],
];

export function parseNumber(text: string): ParsedNumber | null {
  const s = text.trim();
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)$/); // 1 1/2
  if (m) return { value: +m[1] + +m[2] / +m[3], style: "slash" };
  m = s.match(/^(\d+)\/(\d+)$/); // 1/4
  if (m && +m[2] !== 0) return { value: +m[1] / +m[2], style: "slash" };
  m = s.match(new RegExp(`^(\\d+)?\\s*(${GLYPH_CLASS})$`)); // ½, 1 ½, 1½
  if (m) return { value: +(m[1] ?? 0) + GLYPHS[m[2]], style: "glyph" };
  m = s.match(/^\d+(?:[.,]\d+)?$/); // 200, 0.5, 0,5
  if (m) return { value: parseFloat(s.replace(",", ".")), style: "decimal" };
  return null;
}

export function formatNumber(value: number, style: NumberStyle): string {
  if (value >= 10) return String(Math.round(value));
  if (style === "decimal") return String(Math.round(value * 100) / 100);

  let whole = Math.floor(value);
  const rest = value - whole;
  // Nearest measurable fraction (or none / the next whole number)
  const candidates: [number, string, string][] = [
    [0, "", ""],
    ...FRACTIONS,
    [1, "", ""],
  ];
  let [fraction, slash, glyph] = candidates.reduce((best, c) =>
    Math.abs(c[0] - rest) < Math.abs(best[0] - rest) ? c : best,
  );
  if (fraction === 1) {
    whole += 1;
    fraction = 0;
  }
  if (whole === 0 && fraction === 0) [, slash, glyph] = FRACTIONS[0]; // never "0"
  if (style === "glyph") return `${whole || ""}${glyph}` || "0";
  if (!slash) return String(whole);
  return whole ? `${whole} ${slash}` : slash;
}

/**
 * A quantity multiplied by `factor` (new servings / original servings), in the
 * same notation: "200" → "300", "1/2" → "3/4", "½" → "¾", "6-8" → "9-12".
 * Text quantities ("al gusto", "un puñado", "2% del peso total") are returned
 * unchanged.
 */
export function scaleQuantity(quantity: string, factor: number): string {
  if (factor === 1 || !quantity) return quantity;

  const single = parseNumber(quantity);
  if (single) return formatNumber(single.value * factor, single.style);

  // A range "6-8" / "3/4 - 1", or "2-1/2" written for two and a half
  const m = quantity.match(/^(.+?)(\s*-\s*)(.+)$/);
  if (!m) return quantity;
  const [, left, separator, right] = m;
  const a = parseNumber(left);
  const b = parseNumber(right);
  if (!a || !b) return quantity;
  if (b.value < 1 && b.value < a.value && b.style === "slash")
    return formatNumber((a.value + b.value) * factor, "slash");
  // Both ends in one notation: fractions if either end uses them
  const style = a.style !== "decimal" ? a.style : b.style;
  return (
    formatNumber(a.value * factor, style) +
    separator +
    formatNumber(b.value * factor, style)
  );
}

/**
 * A numeric quantity as a range (min = max for a single number): "200",
 * "1 1/2", "½", "6-8", "2-1/2" (two and a half). Null for text quantities
 * ("al gusto", "un puñado").
 */
export function parseQuantity(
  quantity: string,
): { min: number; max: number; style: NumberStyle } | null {
  const single = parseNumber(quantity);
  if (single)
    return { min: single.value, max: single.value, style: single.style };

  const m = quantity.match(/^(.+?)\s*-\s*(.+)$/);
  if (!m) return null;
  const a = parseNumber(m[1]);
  const b = parseNumber(m[2]);
  if (!a || !b) return null;
  if (b.value < 1 && b.value < a.value && b.style === "slash") {
    const value = a.value + b.value;
    return { min: value, max: value, style: "slash" };
  }
  return {
    min: a.value,
    max: b.value,
    style: a.style !== "decimal" ? a.style : b.style,
  };
}

/**
 * An ingredient's quantity for `factor` times the servings. Counted items
 * ("3 huevos", unit "unit") use kitchen fractions ("2 1/3", not "2.33"); the
 * rest keep their notation (see scaleQuantity).
 */
export function scaleIngredientQuantity(
  ingredient: Pick<RecipeIngredient, "quantity" | "unit">,
  factor: number,
): string {
  const quantity = ingredient.quantity ?? "";
  if (factor === 1 || ingredient.unit !== "unit") {
    return scaleQuantity(quantity, factor);
  }
  const parsed = parseQuantity(quantity);
  if (!parsed) return quantity;
  const [min, max] = [parsed.min * factor, parsed.max * factor];
  return min === max
    ? formatNumber(min, "slash")
    : `${formatNumber(min, "slash")}-${formatNumber(max, "slash")}`;
}
