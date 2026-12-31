import type { ReactNode } from "react";
import { Logo } from "@/components/logo";

type PortalViewProps = {
  /** Beside the panel on a desktop, above it on a phone. */
  scene?: ReactNode;
  /** Large text over the landscape. A phone only shows it when asked to. */
  caption: ReactNode;
  captionPlace?: "top" | "bottom";
  showCaptionOnPhone?: boolean;
  /** At the end of the line of the logo. */
  corner?: ReactNode;
  /** On a desktop, the menu of the pages already carries the logo. */
  isLogoInMenu?: boolean;
  children: ReactNode;
};

/** What every page puts over the landscape: a caption, and a panel with its content. */
export function PortalView({
  scene,
  caption,
  captionPlace = "bottom",
  showCaptionOnPhone = false,
  corner,
  isLogoInMenu = false,
  children,
}: PortalViewProps) {
  return (
    <>
      {scene}

      <div className="portal-sky pointer-events-none relative z-1 flex flex-col justify-between gap-4 bg-linear-to-t from-ground/85 via-ground/25 to-transparent p-6 pb-12 lg:hidden">
        <div
          className={`flex items-start justify-between gap-4 ${showCaptionOnPhone || corner ? "" : "mt-auto"}`}
        >
          <Logo className="h-11" />
          <div className="pointer-events-auto">{corner}</div>
        </div>
        {showCaptionOnPhone && caption}
      </div>
      <div
        className={`pointer-events-none relative z-1 max-w-2xl p-6 max-lg:hidden ${captionPlace === "bottom" ? "self-end" : ""}`}
      >
        {caption}
      </div>

      <section className="portal-panel relative z-2 -mt-6 flex grow flex-col rounded-t-3xl border border-line bg-ground px-6 py-6 max-lg:border-x-0 max-lg:border-b-0 sm:px-8 lg:mt-0 lg:w-107 lg:shrink-0 lg:grow-0 lg:rounded-3xl lg:py-[clamp(1.25rem,3.5dvh,2rem)]">
        <div className="mx-auto flex min-h-0 w-full max-w-md grow flex-col">
          <div className="mb-gap flex items-center justify-between max-lg:hidden">
            {!isLogoInMenu && <Logo className="h-11" />}
            <div className="ms-auto">{corner}</div>
          </div>
          {children}
        </div>
      </section>
    </>
  );
}

/** Beyond this length, a title is written smaller so that it stays on a few lines. */
const LONG_TITLE = 28;

export function Caption(props: {
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  const size =
    props.title.length > LONG_TITLE
      ? "text-2xl lg:text-4xl"
      : "text-4xl lg:text-[3.375rem]";

  return (
    <div className="animate-rise">
      <p
        className={`leading-tight font-bold tracking-tight text-balance wrap-anywhere lg:leading-tight rtl:tracking-normal ${size}`}
      >
        {props.title}
      </p>
      <p className="mt-1 text-lg text-pretty lg:mt-2">{props.subtitle}</p>
      {props.children}
    </div>
  );
}
