import { createSignal } from "solid-js";

// Toasts: short messages in a corner, apart from the page (shown by
// components/solid/Toaster.tsx, which a page renders once).

export type Toast = {
  id: number;
  kind: "success" | "error";
  text: string;
  closing: boolean;
};

const SUCCESS_MS = 6000; // errors stay until closed
const FADE_MS = 300;

const [toasts, setToasts] = createSignal<Toast[]>([]);
export { toasts };

let nextId = 1;

export function showToast(
  text: string,
  kind: Toast["kind"] = "success",
): number {
  const id = nextId++;
  setToasts((list) => [...list, { id, kind, text, closing: false }]);
  if (kind === "success") window.setTimeout(() => dismissToast(id), SUCCESS_MS);
  return id;
}

/** Fades the toast out, then removes it. */
export function dismissToast(id: number): void {
  setToasts((list) =>
    list.map((toast) =>
      toast.id === id ? { ...toast, closing: true } : toast,
    ),
  );
  window.setTimeout(
    () => setToasts((list) => list.filter((toast) => toast.id !== id)),
    FADE_MS,
  );
}
