// "Añadir al plan" / "En el plan" on a recipe card (planner mode, home page).
// A sibling of the card's link (a button can't go inside a link), centred at
// the bottom of the card's image, which is its first third, and above the
// card (z-10).
export default function PlanToggleButton(props: {
  title: string;
  inPlan: boolean;
  onToggle: () => void;
}) {
  return (
    <div class="pointer-events-none absolute bottom-2 left-0 z-10 flex w-1/3 justify-center px-1">
      <button
        type="button"
        class="pointer-events-auto toolbar-button gap-1! px-2.5! py-1! text-xs whitespace-nowrap shadow-md"
        aria-pressed={props.inPlan}
        aria-label={
          props.inPlan
            ? `Quitar «${props.title}» del plan`
            : `Añadir «${props.title}» al plan`
        }
        onClick={() => props.onToggle()}
      >
        <span aria-hidden="true" class="text-sm leading-none">
          {props.inPlan ? "✓" : "+"}
        </span>
        <span>{props.inPlan ? "En el plan" : "Añadir"}</span>
      </button>
    </div>
  );
}
