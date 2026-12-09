// What a click on a recipe card does in planner mode (home page): "+ Añadir",
// or "✕ Quitar" for a recipe already in the plan. Shown on hover; always
// shown on cards in the plan ("✓ En el plan") and on touch screens, which
// can't hover. Only a label: the click is handled by the card's wrapper in
// RecipePage, and the bar's status tells screen readers the plan changed.
export default function PlanCardBadge(props: { inPlan: boolean }) {
  return (
    <div
      class="pointer-events-none absolute bottom-2 left-0 z-10 flex w-1/3 justify-center px-1"
      aria-hidden="true"
    >
      <span
        class={`flex items-center gap-1 rounded-full border-2 border-primary px-2.5 py-1 text-xs font-semibold whitespace-nowrap shadow-md ${
          props.inPlan
            ? "bg-primary text-white"
            : "invisible bg-secondary text-primary group-hover:visible [@media(hover:none)]:visible"
        }`}
      >
        {props.inPlan ? (
          <>
            <span class="group-hover:hidden">✓ En el plan</span>
            <span class="hidden group-hover:inline">✕ Quitar</span>
          </>
        ) : (
          <span>+ Añadir</span>
        )}
      </span>
    </div>
  );
}
