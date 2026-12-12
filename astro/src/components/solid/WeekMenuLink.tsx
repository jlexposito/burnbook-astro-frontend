// "Menú semanal": the week menu (/semana), with the same look on the home
// page and the plan (icon only on narrow phones, like Planificar)
export default function WeekMenuLink() {
  return (
    <a
      href="/semana"
      class="toolbar-button"
      aria-label="Menú semanal"
      title="Genera comida y cena para la semana con las etiquetas que elijas"
    >
      {/* Material "calendar month" (outline) */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        class="h-5 w-5"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2zM9 14H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2zm-8 4H7v-2h2v2zm4 0h-2v-2h2v2zm4 0h-2v-2h2v2z" />
      </svg>
      {/* Icon only on narrow phones, like Planificar */}
      <span class="hidden sm:inline" aria-hidden="true">
        Menú semanal
      </span>
    </a>
  );
}
