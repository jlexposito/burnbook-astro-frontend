// solid Select
import { Select, createOptions } from "@thisbeyond/solid-select";

// custom css
import "@styles/SelectInput.css";

// types
import type { Ingredient, SelectValueChangeCallback } from "@utils/interfaces";
import type { Component } from "solid-js";

import { createMemo, createUniqueId, createSignal } from "solid-js";

import LabelComponent from "@solidcomponents/formComponents/LabelComponent";
import { normalizeSearchText } from "@utils/recipeSearch";

const IngredientSelect: Component<{
  label: string;
  name: string;
  options: Ingredient[];
  initialValue?: Ingredient;
  required?: boolean;
  onChange?: SelectValueChangeCallback<Ingredient>;
}> = (props) => {
  const inputId = createUniqueId();
  const initialName = props?.initialValue?.name;
  const initialPrefix = props?.initialValue?.prefix;

  const createOptionsArray = (elements: Ingredient[]) => {
    const options: item[] = [];
    for (let i = 0; i < elements?.length; i++) {
      const opt = elements[i];
      if (typeof opt !== "object") {
        continue;
      }
      const value = opt?.name;
      let label = value;
      if (value === "al_gusto") label = "al gusto";
      if ("prefix" in opt && opt.prefix.length) {
        label = `${opt.prefix} ${value}`;
      }
      options.push({
        label: label,
        value: value,
        disabled: false,
        ...opt,
      });
    }
    return options;
  };

  type item = Ingredient & {
    value: string;
    label: string;
    disabled?: boolean;
  };

  const format = (item: item, type: "option" | "value") => {
    const label = item?.label ? item.label : "error";
    if (type === "option") {
      return label;
    }
    const value = item?.value;
    return value ? value : label;
  };

  const optionsArray = createMemo(() => {
    return createOptionsArray(props.options);
  });

  // The saved ingredient among the options. The options are bare names (the
  // prefix belongs to the recipe line), so match by name if no option has
  // the same prefix too; one missing from the options (added after the
  // build) is shown as it is.
  const selectedValue = createMemo(() => {
    if (!initialName) return undefined;
    const options = optionsArray();
    const key = normalizeSearchText(initialName);
    return (
      options.find(
        (option) =>
          option.name === initialName && option.prefix === initialPrefix,
      ) ??
      options.find(
        (option) => normalizeSearchText(option.name ?? "") === key,
      ) ?? {
        name: initialName,
        prefix: "",
        label: initialName,
        value: initialName,
      }
    );
  });

  const ingredientOptions = createMemo(() => {
    return createOptions(optionsArray(), {
      createable: true,
      key: "label",
    });
  });

  const onChange = (item: item) => {
    if (typeof props.onChange !== "undefined") {
      props.onChange(item);
    }

    if (item) {
      const value =
        "value" in item ? item.value : (item as Partial<item>).label;
      setValue(value);
    } else {
      setValue("");
    }
  };

  const [value, setValue] = createSignal(
    props?.initialValue ? props.initialValue.name : "",
  );

  return (
    <div class="recipe-ingredient">
      <LabelComponent
        label={props.label}
        id={inputId}
        required={props.required ?? true}
      />
      <Select
        id={inputId}
        class="custom"
        {...ingredientOptions()}
        initialValue={selectedValue()}
        format={format}
        onChange={onChange}
        placeholder=""
      />
      <input type="hidden" name={props.name} value={value()} />
    </div>
  );
};

export default IngredientSelect;
