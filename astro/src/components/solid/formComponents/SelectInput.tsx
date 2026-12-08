// solid Select
import { Select } from "@thisbeyond/solid-select";

// custom css
import "@styles/SelectInput.css";

// types
import type { Component } from "solid-js";
import { createUniqueId, createSignal, splitProps, mergeProps } from "solid-js";

import LabelComponent from "@solidcomponents/formComponents/LabelComponent";
import { twMerge } from "tailwind-merge";

const SelectInput: Component<{
  config: any;
  label: string;
  name: string;
  /** The selected option (as created by createOptionsArray) or its value */
  initialValue: any;
  classes?: string;
  required?: boolean;
  format?: any;
}> = (props) => {
  const inputId = createUniqueId();
  const [local, otherProps] = splitProps(props, [
    "classes",
    "required",
    "label",
    "initialValue",
    "format",
    // "onChangeCallback",
  ]);
  const classes = twMerge("custom", local.classes);
  const required = local?.required === true;
  const initialValue = local.initialValue;

  const onChange = (item: any) => {
    const onChangeCallback = props.config?.onChangeCallback;
    if (typeof onChangeCallback !== "undefined") {
      onChangeCallback(item);
    }
    if (item) {
      setValue(item?.value ? item.value : item.label);
    }
  };

  // config comes from createOptions() (options, filterable, …): untyped on purpose
  const config: any = mergeProps(
    {
      placeholder: "",
    },
    otherProps.config,
  );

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
      <LabelComponent required={required} label={props.label} id={inputId} />
      <Select
        id={inputId}
        class={classes}
        {...config}
        onChange={onChange}
        format={local?.format}
        initialValue={initialValue}
      />
      <input type="hidden" name={props.name} value={value()} />
    </div>
  );
};

export { SelectInput };
