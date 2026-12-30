import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { FieldsBackdrop } from "@/components/fields-backdrop";
import { Logo } from "@/components/logo";
import { ServiceList, ServiceListPending } from "@/components/service-list";

export default function HomePage() {
  const t = useTranslations("Home");
  const documentationUrl = `${process.env.PUBLIC_API_URL ?? "http://localhost:3001"}/api/docs`;

  return (
    <main className="relative isolate flex min-h-dvh flex-col justify-end lg:flex-row lg:items-stretch lg:justify-between lg:p-5">
      <FieldsBackdrop className="absolute inset-0 -z-10 size-full" />
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-ground/90 via-ground/10 to-transparent max-lg:hidden" />

      <div className="bg-linear-to-t from-ground via-ground/75 to-transparent px-6 pt-48 pb-14 lg:self-end lg:bg-none lg:p-6">
        <h1 className="text-4xl font-bold tracking-tight text-balance rtl:tracking-normal lg:text-[3.375rem] lg:leading-tight">
          {t("title")}
        </h1>
        <p className="mt-2 text-lg text-pretty">{t("subtitle")}</p>
      </div>

      <section className="-mt-6 flex flex-col justify-center rounded-t-3xl border border-line bg-ground p-8 lg:mt-0 lg:w-107 lg:shrink-0 lg:rounded-3xl">
        <Logo className="h-12" />
        <h2 className="mt-12 text-3xl font-semibold tracking-tight rtl:tracking-normal">
          {t("statusTitle")}
        </h2>
        <p className="mt-1 text-muted">{t("statusSubtitle")}</p>

        <Suspense fallback={<ServiceListPending />}>
          <ServiceList />
        </Suspense>

        <a
          href={documentationUrl}
          className="mt-6 flex min-h-13 items-center justify-center rounded-2xl bg-lime px-5 text-center font-bold text-ground transition-colors hover:bg-ink"
        >
          {t("documentation")}
        </a>
      </section>
    </main>
  );
}
