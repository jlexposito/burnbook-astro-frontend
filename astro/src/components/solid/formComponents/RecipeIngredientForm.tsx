import { createMemo, createSignal, untrack } from "solid-js";

import type { Component } from "solid-js";
import type {
  ComboboxOption,
  Ingredient,
  RecipeIngredient,
} from "@utils/interfaces";

import FormInput from "@solidcomponents/formComponents/FormInput";
import { SelectInput } from "@solidcomponents/formComponents/SelectInput";

import IngredientSelect from "@solidcomponents/formComponents/IngredientSelect";

import { createOptionsArray } from "@solidcomponents/formComponents/utils";

import { createOptions } from "@thisbeyond/solid-select";

const RecipeIngredientForm: Component<{
  id: string;
  unitOptions: ComboboxOption[];
  ingredientData?: RecipeIngredient | null;
  ingredientOptions: Ingredient[];
}> = (props) => {
  // The row's saved values, read once: after that the inputs hold the state
  const initialData = untrack(() => props.ingredientData);
  const ingredient = initialData?.ingredient;
  const quantity = initialData?.quantity;
  const unit = initialData?.unit;
  const [optional, setOptional] = createSignal(initialData?.optional ?? false);

  const unitOptionsArray = createMemo(() => {
    return createOptionsArray(props.unitOptions);
  });

  const unitConfig = createMemo(() => {
    const optionsConfig = createOptions(unitOptionsArray(), {
      key: "label",
    });
    optionsConfig["placeholder"] = "";
    return optionsConfig;
  });

  type item = {
    label: string;
    value: string;
  };

  const selectedUnitValue = createMemo(() => {
    return unitOptionsArray().find((option: item) => option?.value === unit);
  });

  const initialPrefix = ingredient?.prefix;
  const [prefix, setPrefix] = createSignal(initialPrefix ? initialPrefix : "");

  // Options with a prefix of their own fill it in (the API now sends bare
  // names, so this keeps what was typed)
  const onNameChange = (item: Ingredient) => {
    if (typeof item !== "object" || item === null) return;

    if (item.prefix) {
      setPrefix(item.prefix);
    }
  };

  return (
    <>
      <div class="ingredient-form mt-2 mb-6 border-b-2 border-dashed border-secondary-dark/40 pb-4 last:mb-0 last:border-0 last:pb-2 md:mb-0 md:border-0 md:pb-0">
        <div class="flex flex-wrap items-end gap-y-2">
          <div class="w-full px-1 sm:w-1/2 md:mb-0 md:w-1/5 lg:px-1.5">
            <FormInput
              name="ingredient_prefix[]"
              autocomplete="off"
              label="Detalle"
              placeholder="dientes de / picado"
              title="Lo que acaba en «de» va delante del ingrediente (dientes de ajo); lo demás, detrás (ajo picado). Para los dos: «dientes de, picados»."
              value={prefix()}
            />
          </div>
          <div class="w-full px-1 sm:w-1/2 md:mb-0 md:w-2/5 lg:px-1.5">
            <IngredientSelect
              label="Ingrediente"
              name="ingredient_name[]"
              options={props.ingredientOptions}
              initialValue={ingredient}
              onChange={onNameChange}
            />
          </div>
          <div class="w-1/2 px-1 md:mb-0 md:w-1/5 lg:px-1.5">
            <FormInput
              name="ingredient_quantity[]"
              label="Cantidad"
              type="text"
              required={false}
              classes={"text-center"}
              value={quantity}
            />
          </div>
          <div class="w-1/2 px-1 md:mb-0 md:w-1/5 lg:px-1.5">
            <SelectInput
              label="Unidad"
              name="ingredient_unit[]"
              initialValue={selectedUnitValue()}
              classes={"text-center justify-center"}
              required={true}
              config={unitConfig()}
            />
          </div>
          <div class="w-full px-1 lg:px-1.5">
            <label class="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={optional()}
                onChange={(e) => setOptional(e.currentTarget.checked)}
              />
              Opcional
            </label>
            {/* Sent for every row, so the values line up with the other lists */}
            <input
              type="hidden"
              name="ingredient_optional[]"
              value={optional() ? "true" : "false"}
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default RecipeIngredientForm;
