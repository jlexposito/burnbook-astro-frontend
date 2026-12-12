// The week menu drawn as a PNG, to share in Telegram and the like: drawn on a
// canvas by hand, so it needs no library and looks the same everywhere.

export interface ImageMeal {
  meal: string;
  title: string | null;
  minutes?: number | null;
}
export interface ImageDay {
  day: string;
  meals: ImageMeal[];
}

const WIDTH = 1080;
const PAD = 56;
const GAP = 28;
const COLS = 2;
const CARD_PAD = 28;
const LABEL_W = 120;

const COLOR = {
  page: "#faf0dc",
  card: "#ffffff",
  border: "#e0a189",
  rule: "#f1d9cc",
  text: "#541802",
  muted: "#8a5a48",
};

/** Lines of `text` that fit in `width` with the context's current font. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export async function weekMenuImage(
  days: ImageDay[],
  subtitle: string,
  footer: string,
): Promise<Blob> {
  await document.fonts?.ready;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  const font = (weight: number, size: number) =>
    `${weight} ${size}px ${family}`;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const cardW = (WIDTH - PAD * 2 - GAP * (COLS - 1)) / COLS;
  const titleW = cardW - CARD_PAD * 2 - LABEL_W;

  // Measure first: each card's meals, wrapped, and its height
  const TITLE_LH = 36;
  const ROW_GAP = 18;
  const DAY_H = 52;
  const cards = days.map((d) => {
    const rows = d.meals.map((m) => {
      ctx.font = font(600, 28);
      const lines = m.title ? wrap(ctx, m.title, titleW) : ["Sin planificar"];
      const height = lines.length * TITLE_LH + (m.minutes ? 30 : 0);
      return { ...m, lines, height };
    });
    const height =
      CARD_PAD * 2 +
      DAY_H +
      rows.reduce((h, r) => h + r.height, 0) +
      ROW_GAP * (rows.length - 1) * 2;
    return { day: d.day, rows, height };
  });
  const HEAD_H = 150;
  let y = PAD + HEAD_H;
  const placed: { x: number; y: number; card: (typeof cards)[number] }[] = [];
  for (let i = 0; i < cards.length; i += COLS) {
    const row = cards.slice(i, i + COLS);
    const h = Math.max(...row.map((c) => c.height));
    row.forEach((card, c) =>
      placed.push({
        x: PAD + c * (cardW + GAP),
        y,
        card: { ...card, height: h },
      }),
    );
    y += h + GAP;
  }
  const height = y - GAP + PAD + 40;

  // Twice the pixels: sharp on phones
  const scale = 2;
  canvas.width = WIDTH * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  ctx.fillStyle = COLOR.page;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.textBaseline = "top";

  ctx.fillStyle = COLOR.text;
  ctx.font = font(700, 60);
  ctx.fillText("Menú semanal", PAD, PAD);
  ctx.fillStyle = COLOR.muted;
  ctx.font = font(400, 30);
  ctx.fillText(subtitle, PAD, PAD + 80);

  for (const { x, y, card } of placed) {
    ctx.fillStyle = COLOR.card;
    ctx.strokeStyle = COLOR.border;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, card.height, 20);
    ctx.fill();
    ctx.stroke();

    let cy = y + CARD_PAD;
    ctx.fillStyle = COLOR.text;
    ctx.font = font(700, 34);
    ctx.fillText(card.day, x + CARD_PAD, cy);
    cy += DAY_H;
    card.rows.forEach((r, i) => {
      if (i > 0) {
        cy += ROW_GAP;
        ctx.fillStyle = COLOR.rule;
        ctx.fillRect(x + CARD_PAD, cy, cardW - CARD_PAD * 2, 2);
        cy += ROW_GAP;
      }
      ctx.fillStyle = COLOR.muted;
      ctx.font = font(400, 24);
      ctx.fillText(r.meal, x + CARD_PAD, cy + 5);
      ctx.fillStyle = r.title ? COLOR.text : COLOR.muted;
      ctx.font = r.title ? font(600, 28) : `italic ${font(400, 28)}`;
      r.lines.forEach((line, l) =>
        ctx.fillText(line, x + CARD_PAD + LABEL_W, cy + l * TITLE_LH),
      );
      if (r.minutes) {
        ctx.fillStyle = COLOR.muted;
        ctx.font = font(400, 22);
        ctx.fillText(
          `${r.minutes} min`,
          x + CARD_PAD + LABEL_W,
          cy + r.lines.length * TITLE_LH + 2,
        );
      }
      cy += r.height;
    });
  }

  ctx.fillStyle = COLOR.muted;
  ctx.font = font(400, 22);
  ctx.textAlign = "right";
  ctx.fillText(footer, WIDTH - PAD, height - PAD - 10);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("toBlob"))),
      "image/png",
    ),
  );
}
