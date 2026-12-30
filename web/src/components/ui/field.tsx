import { type ComponentProps, type ReactNode, useId } from "react";

type FrameProps = {
  label: string;
  /** Shown instead of the hint. */
  error?: string;
  hint?: ReactNode;
};

type FieldProps = ComponentProps<"input"> &
  FrameProps & {
    /** Placed at the end of the input, such as a button. */
    adornment?: ReactNode;
  };

const controlStyle =
  "h-control w-full rounded-2xl border border-field bg-surface px-4 transition-colors duration-200 outline-none placeholder:text-muted hover:border-muted focus:border-lime focus:ring-3 focus:ring-lime/20 aria-invalid:border-alert aria-invalid:focus:ring-alert/20";

export function Field({ label, error, hint, adornment, ...props }: FieldProps) {
  return (
    <FieldFrame label={label} error={error} hint={hint}>
      {(aria) => (
        <>
          <input
            {...props}
            {...aria}
            className={`${controlStyle} ${adornment ? "pe-13" : ""}`}
          />
          {adornment}
        </>
      )}
    </FieldFrame>
  );
}

type SelectFieldProps = ComponentProps<"select"> &
  FrameProps & {
    /** Leaves more room to the text, in half of a panel. */
    isNarrow?: boolean;
  };

export function SelectField({
  label,
  error,
  hint,
  isNarrow = false,
  children,
  ...props
}: SelectFieldProps) {
  return (
    <FieldFrame label={label} error={error} hint={hint}>
      {(aria) => (
        <>
          <select
            {...props}
            {...aria}
            className={`${controlStyle} cursor-pointer appearance-none text-ellipsis ${isNarrow ? "ps-3.5 pe-8" : "pe-11"} invalid:text-muted *:text-ink`}
          >
            {children}
          </select>
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 my-auto size-5 fill-none stroke-muted stroke-2 ${isNarrow ? "end-2.5" : "end-4"}`}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </>
      )}
    </FieldFrame>
  );
}

type Aria = Pick<
  ComponentProps<"input">,
  "id" | "aria-invalid" | "aria-describedby"
>;

function FieldFrame({
  label,
  error,
  hint,
  children,
}: FrameProps & { children: (aria: Aria) => ReactNode }) {
  const id = useId();
  const messageId = `${id}-message`;
  const hasMessage = Boolean(error || hint);

  return (
    <div>
      {/* The message shares the line of the label: showing it moves nothing. */}
      <div className="mb-1 flex items-center justify-between gap-3">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        {hasMessage && (
          <div id={messageId} className="text-end text-sm text-muted">
            {error ? (
              <p className="animate-reveal text-alert">{error}</p>
            ) : (
              hint
            )}
          </div>
        )}
      </div>
      <div className="relative">
        {children({
          id,
          "aria-invalid": Boolean(error),
          "aria-describedby": hasMessage ? messageId : undefined,
        })}
      </div>
    </div>
  );
}
