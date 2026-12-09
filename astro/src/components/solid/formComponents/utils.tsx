import { type Accessor, type Resource, type Setter } from "solid-js";
import type {
  Ingredient,
  Unit,
  ComboboxOption,
  formValues,
  selectElementType,
  selectOptionType,
} from "@utils/interfaces";

export const createSelectOptions = (
  elements: Resource<selectElementType[]>,
): selectOptionType => {
  const options: selectOptionType = [];

  for (let i = 0; i < elements()?.length; i++) {
    const opt = elements()[i];
    let value = opt.name;
    if ("prefix" in opt && opt.prefix.length) {
      value = `${opt.prefix} ${value}`;
    }
    options.push({
      label: value,
      value: value,
      disabled: false,
    });
  }
  return options;
};

export const removeElement = <T extends formValues>(
  id: string,
  elements: Accessor<T[]>,
  setElements: Setter<T[]>,
): void => {
  const elementPos = elements()
    .map(function (x) {
      return x.id;
    })
    .indexOf(id);
  if (elementPos > -1) {
    const newElements: T[] = [...elements()];
    newElements.splice(elementPos, 1);
    setElements(newElements);
  }
};

/** An option for the select inputs: the source element plus label and value */
export type SelectOption = Partial<Ingredient & Unit & ComboboxOption> & {
  label?: string;
  value?: string;
  disabled?: boolean;
};

// Also receives ready-made ComboboxOptions: their own label/value win via ...opt
export const createOptionsArray = (
  elements: Array<Ingredient | Unit | ComboboxOption>,
): SelectOption[] => {
  const options: SelectOption[] = [];
  for (let i = 0; i < elements?.length; i++) {
    const opt = elements[i];
    if (typeof opt !== "object") {
      continue;
    }
    const value = "name" in opt ? opt.name : undefined;
    let label = value;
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

/**
 * The form's current contents as a string, to tell whether anything changed
 * (a chosen file counts by name and size).
 */
export const serializeForm = (form: HTMLFormElement): string =>
  JSON.stringify(
    [...new FormData(form)].map(([name, value]) => [
      name,
      typeof value === "string" ? value : `${value.name}:${value.size}`,
    ]),
  );
