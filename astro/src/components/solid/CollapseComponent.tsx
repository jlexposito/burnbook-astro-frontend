import "@styles/CollapseComponent.css";

import { type JSX, type Component, createSignal } from "solid-js";
import { Collapse } from "solid-collapse";

const CollapseComponent: Component<{
  title: string;
  expanded?: boolean;
  titleClasses?: string;
  classes?: string;
  children: JSX.Element;
}> = (props) => {
  // Only the initial state: after that the user opens and closes it
  // eslint-disable-next-line solid/reactivity
  const [isExpanded, setIsExpanded] = createSignal(props.expanded ?? false);
  const toggleExpanded = (event: Event): void => {
    event.preventDefault();
    setIsExpanded(!isExpanded());
  };

  return (
    <div
      classList={{
        collapsable: true,
        expanded: isExpanded(),
      }}
    >
      <div class="title" onClick={toggleExpanded}>
        <button
          class={props.titleClasses ? props.titleClasses : "toggleButton"}
          onClick={(event) => {
            event.preventDefault();
          }}
        >
          {props.title}
        </button>
        <span class="ChevronButton hover:cursor-pointer">
          <svg
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="transition-transform duration-200 ease-out"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </span>
      </div>
      <Collapse
        value={isExpanded()}
        class={`CollapseTransition ${props.classes ?? ""}`.trim()}
      >
        {props.children}
      </Collapse>
    </div>
  );
};
export default CollapseComponent;
