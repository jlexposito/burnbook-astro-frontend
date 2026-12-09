import { type Component, mergeProps } from "solid-js";

const LabelComponent: Component<{
  label: string;
  id: string;
  classes?: string;
  required?: boolean;
}> = (props) => {
  const merged = mergeProps(
    {
      classes:
        "block uppercase tracking-wide text-gray-700 text-xs font-bold mb-2 hover:cursor-pointer",
      required: false,
    },
    props,
  );

  return (
    <>
      <label class={merged.classes} for={props.id}>
        {merged.required ? `${props.label} *` : props.label}
      </label>
    </>
  );
};

export default LabelComponent;
