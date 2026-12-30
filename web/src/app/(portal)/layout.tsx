import { useTranslations } from "next-intl";
import { Landscape } from "@/components/landscape/landscape";
import { Logo } from "@/components/logo";
import { Portal } from "@/components/portal";

export default function PortalLayout({ children }: LayoutProps<"/">) {
  const t = useTranslations("Portal");

  return (
    <Portal>
      <Landscape className="absolute inset-0 -z-10 max-lg:bottom-auto max-lg:h-[max(24rem,60dvh)]" />
      <div className="portal-shade pointer-events-none absolute inset-0 -z-10 bg-linear-to-t from-ground/90 via-ground/10 to-transparent max-lg:hidden" />

      <div className="portal-sky pointer-events-none flex flex-col justify-end bg-linear-to-t from-ground/80 to-transparent p-6 pb-12 lg:hidden">
        <Logo className="h-11" />
      </div>
      <div className="pointer-events-none self-end p-6 max-lg:hidden">
        <p className="animate-rise text-[3.375rem] leading-tight font-bold tracking-tight text-balance rtl:tracking-normal">
          {t("title")}
        </p>
        <p className="animate-rise mt-2 text-lg text-pretty [--order:1]">
          {t("subtitle")}
        </p>
      </div>

      <section className="-mt-6 flex grow flex-col rounded-t-3xl border border-line bg-ground px-6 py-6 max-lg:border-x-0 max-lg:border-b-0 sm:px-8 lg:mt-0 lg:w-107 lg:shrink-0 lg:grow-0 lg:rounded-3xl lg:py-[clamp(1.25rem,3.5dvh,2rem)]">
        <div className="mx-auto flex w-full max-w-md grow flex-col">
          <Logo className="mb-gap h-11 max-lg:hidden" />
          {children}
        </div>
      </section>
    </Portal>
  );
}
