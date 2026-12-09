// Fixed bar at the bottom of the home page while the plan has recipes.
export default function PlannerBar(props: { count: number }) {
  return (
    <div class="fixed inset-x-0 bottom-0 z-40 border-t-2 border-primary bg-white/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.1)] backdrop-blur-sm">
      <div class="mx-auto flex max-w-3xl items-center justify-between gap-3">
        <p class="font-semibold text-primary" role="status">
          {props.count} {props.count === 1 ? "receta" : "recetas"} en el plan
        </p>
        <a href="/plan" class="toolbar-button">
          <span>Ver plan</span>
          <span aria-hidden="true">→</span>
        </a>
      </div>
    </div>
  );
}
