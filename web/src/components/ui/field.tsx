import { type ComponentProps, type ReactNode, useId } from "react";

type FieldProps = ComponentProps<"input"> & {
  label: string;
  /** Shown instead of the hint. */
  error?: string;
  hint?: ReactNode;
  /** Placed at the end of the input, such as a button. */
  adornment?: ReactNode;
};

export function Field({ label, error, hint, adornment, ...props }: FieldProps) {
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
        <input
          {...props}
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={hasMessage ? messageId : undefined}
          className={`h-control w-full rounded-2xl border border-field bg-surface px-4 transition-colors duration-200 outline-none placeholder:text-muted hover:border-muted focus:border-lime focus:ring-3 focus:ring-lime/20 aria-invalid:border-alert aria-invalid:focus:ring-alert/20 ${adornment ? "pe-13" : ""}`}
        />
        {adornment}
      </div>
    </div>
  );
}
