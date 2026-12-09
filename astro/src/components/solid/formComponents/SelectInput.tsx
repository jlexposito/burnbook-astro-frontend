// solid Select
import { Select, createOptions } from "@thisbeyond/solid-select";

// custom css
import "@styles/SelectInput.css";

// types
import type { Component } from "solid-js";
import { createUniqueId, createSignal, splitProps } from "solid-js";

import LabelComponent from "@solidcomponents/formComponents/LabelComponent";
import type { SelectOption } from "@solidcomponents/formComponents/utils";
import { twMerge } from "tailwind-merge";

const SelectInput: Component<{
  /** What createOptions() returns (options, filterable, …) */
  config: ReturnType<typeof createOptions>;
  label: string;
  name: string;
  /** The selected option (as created by createOptionsArray) or its value */
  initialValue?: SelectOption | string;
  classes?: string;
  required?: boolean;
  format?: (item: SelectOption, type: "option" | "value") => string;
}> = (props) => {
  const inputId = createUniqueId();
  const [local, otherProps] = splitProps(props, [
    "classes",
    "required",
    "label",
    "initialValue",
    "format",
  ]);
  const initialValue = local.initialValue;

  const onChange = (item: SelectOption | null) => {
    if (item) {
      setValue(item?.value ? item.value : item.label);
    }
  };

  const config = () => ({ placeholder: "", ...otherProps.config });

  // The hidden input needs the option's value: an option object here would
  // be sent to the API as "[object Object]"
  const initialFieldValue = (): string => {
    const initial = props?.initialValue;
    if (!initial) return "";
    if (typeof initial === "object")
      return String(initial.value ?? initial.label ?? "");
    return String(initial);
  };
  const [value, setValue] = createSignal(initialFieldValue());

  return (
    <div class="recipe-ingredient">
      <LabelComponent
        required={local.required === true}
        label={props.label}
        id={inputId}
      />
      <Select
        id={inputId}
        class={twMerge("custom", local.classes)}
        {...config()}
        onChange={onChange}
        format={local?.format}
        initialValue={initialValue}
      />
      <input type="hidden" name={props.name} value={value()} />
    </div>
  );
};

export { SelectInput };
