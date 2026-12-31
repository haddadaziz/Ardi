type ToggleProps<T extends string> = {
  label: string;
  value: T;
  options: (readonly [value: T, label: string])[];
  onChange: (value: T) => void;
};

/** Small buttons side by side, of which one is always chosen. */
export function Toggle<T extends string>(props: ToggleProps<T>) {
  return (
    <div
      role="group"
      aria-label={props.label}
      className="flex grow gap-1 rounded-2xl bg-surface p-1"
    >
      {props.options.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === props.value}
          onClick={() => props.onChange(value)}
          className="min-h-10 grow cursor-pointer rounded-xl px-1.5 sm:px-3 font-semibold whitespace-nowrap text-muted transition-colors duration-200 hover:text-ink aria-pressed:bg-ground aria-pressed:text-ink"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
