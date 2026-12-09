// "Añadir al plan" / "En el plan" on a recipe card (planner mode, home page).
// A sibling of the card's link, placed over its bottom-right corner: a button
// can't go inside a link.
export default function PlanToggleButton(props: {
  title: string;
  inPlan: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      class="absolute right-2 bottom-2 toolbar-button shadow-md"
      aria-pressed={props.inPlan}
      aria-label={
        props.inPlan
          ? `Quitar «${props.title}» del plan`
          : `Añadir «${props.title}» al plan`
      }
      onClick={() => props.onToggle()}
    >
      <span aria-hidden="true" class="text-base leading-none">
        {props.inPlan ? "✓" : "+"}
      </span>
      <span>{props.inPlan ? "En el plan" : "Añadir"}</span>
    </button>
  );
}
