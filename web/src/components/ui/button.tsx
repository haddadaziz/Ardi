import type { ComponentProps } from "react";

const variants = {
  primary: "bg-lime text-ground hover:bg-lime-bright",
  outline: "border border-line text-ink hover:border-muted hover:bg-surface",
};

/** Also for a link that looks like a button. */
export function buttonStyle(variant: keyof typeof variants): string {
  return `flex min-h-control w-full cursor-pointer items-center justify-center gap-3 rounded-2xl px-3 text-center sm:px-5 font-bold transition duration-200 active:scale-[0.98] aria-disabled:cursor-progress ${variants[variant]}`;
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: keyof typeof variants;
  pending?: boolean;
};

export function Button({
  variant = "primary",
  pending = false,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      aria-disabled={pending}
      onClick={pending ? (event) => event.preventDefault() : props.onClick}
      className={`${buttonStyle(variant)} ${className}`}
    >
      {pending && (
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-current border-e-transparent"
        />
      )}
      {children}
    </button>
  );
}
