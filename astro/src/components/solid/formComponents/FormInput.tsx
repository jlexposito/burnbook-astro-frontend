import {
  type JSX,
  type Component,
  createUniqueId,
  splitProps,
  type SplitProps as _SplitProps,
} from "solid-js";
import { twMerge } from "tailwind-merge";

import LabelComponent from "@solidcomponents/formComponents/LabelComponent";

type SplitProps<T, K extends (readonly (keyof T)[])[]> = T extends unknown
  ? _SplitProps<T, K>
  : never;

type InputTypes = "text" | "input" | "textarea" | "number" | "file";

type Test<T extends InputTypes = InputTypes> = {
  id?: string;
  name?: string;
  label?: string;
  required?: boolean;
  /** Called with the field's id and new value */
  onChange?: (id: string, value: string) => void;
  classes?: string;
} & (T extends "textarea"
  ? Omit<JSX.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> & {
      type: T;
    }
  : Omit<JSX.InputHTMLAttributes<HTMLInputElement>, "onChange"> & {
      type?: T;
    });

const FormInput: Component<Test> = (props) => {
  const fallbackId = createUniqueId();
  const id = () => props.id || fallbackId;
  const classes = () => twMerge("max-w-full w-full px-3", props.classes);
  const label = () => props.label || props.name;
  const [_local, htmlattributes] = splitProps(props, [
    "label",
    "onChange",
  ]) as SplitProps<typeof props, [("label" | "onChange")[]]>;

  return (
    <>
      <LabelComponent id={id()} label={label()} required={props.required} />
      {htmlattributes.type === "textarea" ? (
        <textarea id={id()} class={classes()} {...htmlattributes}>
          {props?.value ? props.value : ""}
        </textarea>
      ) : (
        <input
          id={id()}
          class={classes()}
          {...htmlattributes}
          onChange={(e) => {
            if (typeof props.onChange === "function") {
              props.onChange(id(), e.target.value);
            }
          }}
        />
      )}
    </>
  );
};

export default FormInput;
