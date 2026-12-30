type ChoiceFieldProps<T extends string> = {
  label: string;
  name: string;
  options: (readonly [value: T, label: string])[];
  defaultValue: T;
};

/** A choice between two values, as two large buttons. */
export function ChoiceField<T extends string>(props: ChoiceFieldProps<T>) {
  return (
    <fieldset className="relative">
      <legend className="mb-1 font-semibold">{props.label}</legend>
      <div className="grid grid-cols-2 gap-3">
        {props.options.map(([value, label]) => (
          <label
            key={value}
            className="flex h-control cursor-pointer items-center justify-center rounded-2xl border border-field bg-surface font-semibold text-muted transition duration-200 hover:border-muted active:scale-[0.98] has-checked:border-lime has-checked:bg-lime/10 has-checked:text-ink has-focus-visible:ring-3 has-focus-visible:ring-lime/20"
          >
            <input
              type="radio"
              name={props.name}
              value={value}
              defaultChecked={value === props.defaultValue}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
