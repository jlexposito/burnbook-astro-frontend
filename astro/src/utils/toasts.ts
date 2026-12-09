// Toasts: short messages in the bottom-left corner (full width on phones),
// apart from the page. Plain DOM, so any page can show one without a
// framework island; BaseLayout shows the one left by showToastAfterNavigation.

export type ToastKind = "success" | "info" | "error";

const SUCCESS_MS = 6000; // errors stay until closed
const FADE_MS = 300;
const PENDING_KEY = "pendingToast";

const HIDDEN = ["translate-y-2", "opacity-0"];
const ICONS: Record<ToastKind, string> = {
  success: '<path d="M3.5 8.5l3 3 6-7" />',
  info: '<path d="M8 7v5M8 4h.01" />',
  error: '<path d="M8 4v5M8 12h.01" />',
};
const CLOSE_ICON =
  '<svg viewBox="0 0 16 16" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>';

const open = new Map<number, HTMLElement>();
let nextId = 1;

function container(): HTMLElement {
  let element = document.getElementById("toasts");
  if (!element) {
    element = document.createElement("div");
    element.id = "toasts";
    element.className =
      "pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-start gap-2 sm:right-auto sm:bottom-6 sm:left-6 print:hidden";
    document.body.append(element);
  }
  return element;
}

/** Shows a toast; returns its id, for dismissToast. */
export function showToast(text: string, kind: ToastKind = "success"): number {
  const id = nextId++;
  const error = kind === "error";
  const card = document.createElement("div");
  card.setAttribute("role", error ? "alert" : "status");
  card.className = [
    "pointer-events-auto flex w-full items-start gap-3 rounded-lg border-l-4 bg-white px-4 py-3 shadow-lg ring-1 ring-black/5 motion-safe:transition motion-safe:duration-300 sm:w-96",
    {
      success: "border-green-600 text-green-900",
      info: "border-primary text-primary",
      error: "border-red-500 text-red-800",
    }[kind],
    ...HIDDEN,
  ].join(" ");

  const icon = document.createElement("span");
  icon.setAttribute("aria-hidden", "true");
  const iconColor = {
    success: "bg-green-600",
    info: "bg-primary",
    error: "bg-red-500",
  }[kind];
  icon.className = `mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-white ${iconColor}`;
  icon.innerHTML = `<svg viewBox="0 0 16 16" class="size-3" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[kind]}</svg>`;

  const message = document.createElement("p");
  message.className = "grow text-sm leading-snug";
  message.textContent = text;

  // The "!" beats the global button rule (border and padding)
  const close = document.createElement("button");
  close.type = "button";
  close.setAttribute("aria-label", "Cerrar aviso");
  close.className =
    "-my-0.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border-0! p-0! opacity-60 transition hover:bg-current/10 hover:opacity-100 focus-visible:ring-2 focus-visible:ring-current focus-visible:outline-none";
  close.innerHTML = CLOSE_ICON;
  close.addEventListener("click", () => dismissToast(id));

  card.append(icon, message, close);
  container().append(card);
  open.set(id, card);
  // Slides in on the next frame
  requestAnimationFrame(() =>
    requestAnimationFrame(() => card.classList.remove(...HIDDEN)),
  );
  if (!error) window.setTimeout(() => dismissToast(id), SUCCESS_MS);
  return id;
}

/** Fades the toast out, then removes it. */
export function dismissToast(id: number): void {
  const card = open.get(id);
  if (!card) return;
  open.delete(id);
  card.classList.add(...HIDDEN);
  window.setTimeout(() => card.remove(), FADE_MS);
}

/** Shows the toast on the next page (for a message given just before a redirect). */
export function showToastAfterNavigation(
  text: string,
  kind: ToastKind = "success",
): void {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({ text, kind }));
  } catch {
    // No storage: the toast is only lost
  }
}

/** Shows the toast left by showToastAfterNavigation, if any (BaseLayout). */
export function showPendingToast(): void {
  let pending: { text?: unknown; kind?: unknown } | null;
  try {
    pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null");
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    return;
  }
  if (pending && typeof pending.text === "string")
    showToast(
      pending.text,
      pending.kind === "error" || pending.kind === "info"
        ? pending.kind
        : "success",
    );
}
