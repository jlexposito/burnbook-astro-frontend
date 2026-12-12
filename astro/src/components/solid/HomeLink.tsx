// "Inicio": back to the recipe list, on the planner pages (the recipe page
// has the same button in RecipeToolbar.astro)
export default function HomeLink() {
  return (
    <a href="/" class="toolbar-button" title="Volver a las recetas">
      {/* Material "home" (outline) */}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        class="h-5 w-5"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 5.69l5 4.5V18h-2v-6H9v6H7v-7.81l5-4.5M12 3 2 12h3v8h6v-6h2v6h6v-8h3L12 3z" />
      </svg>
      <span>Inicio</span>
    </a>
  );
}
