import { useTranslations } from "next-intl";
import { RegionMap } from "@/components/farm/region-map";
import { Fact } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { PageHeading } from "@/components/page-heading";
import { Caption, PortalView } from "@/components/portal-view";
import type { PublicLot } from "@/lib/api";
import { useProductName } from "./use-product-name";

/** What a buyer learns from a lot: where it comes from, its treatments and its history. */
export function PublicLotView({ lot }: { lot: PublicLot }) {
  const t = useTranslations("PublicLot");
  const tRegions = useTranslations("Regions");
  const productName = useProductName();
  const showDay = useShowDay();
  const product = productName(lot.cropCode);
  const region = tRegions(lot.region);

  return (
    <PortalView
      scene={<RegionMap region={lot.region} />}
      captionPlace="top"
      caption={<Caption title={region} subtitle={t("country")} />}
    >
      <article className="animate-rise space-y-gap lg:my-auto">
        <PageHeading
          title={product}
          subtitle={[lot.cooperative, region].filter(Boolean).join(" · ")}
        />
        <DarBadge lot={lot} />
        <dl className="divide-y divide-line border-y border-line">
          <Fact label={t("harvested")}>{showDay(lot.harvestDate)}</Fact>
          <Fact label={t("quality")}>{lot.qualityGrade}</Fact>
          <Fact label={t("code")}>
            <span className="tabular-nums">{lot.lotCode}</span>
          </Fact>
        </dl>
        <History lot={lot} />
        <p className="text-sm text-pretty text-muted">{t("source")}</p>
      </article>
    </PortalView>
  );
}

function DarBadge({ lot }: { lot: PublicLot }) {
  const t = useTranslations("PublicLot");
  const showDay = useShowDay();
  const { isDarRespected, treatment } = lot;
  const days = treatment && {
    treatedOn: showDay(treatment.treatedOn),
    endDate: showDay(treatment.endDate),
  };
  return (
    <section
      className={`flex gap-3 rounded-2xl border px-4 py-3 ${isDarRespected ? "border-lime/40 bg-lime/10" : "border-alert/40 bg-alert/10"}`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`mt-0.5 size-6 shrink-0 fill-none stroke-2 ${isDarRespected ? "stroke-lime" : "stroke-alert"}`}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9.5" />
        <path d={isDarRespected ? "M7.5 12.5l3 3 6-6.5" : "M12 7v6M12 16.5v.01"} />
      </svg>
      <div className="min-w-0">
        <h2
          className={`text-lg font-bold ${isDarRespected ? "text-lime" : "text-alert"}`}
        >
          {t(isDarRespected ? "respected" : "notRespected")}
        </h2>
        <p className="text-sm text-pretty">
          {!days
            ? t("noTreatment")
            : t(isDarRespected ? "treated" : "tooEarly", days)}
        </p>
        <p className="mt-1 text-sm text-pretty text-muted">{t("explain")}</p>
      </div>
    </section>
  );
}

function History({ lot }: { lot: PublicLot }) {
  const t = useTranslations("PublicLot");
  const showDay = useShowDay();
  const { steps, harvestDate } = lot;
  const rows = [
    ...steps.map(({ type, count, from, to }) => ({
      key: type,
      name: t(`steps.${type}`, { count }),
      days:
        from === to
          ? showDay(from)
          : t("period", { from: showDay(from), to: showDay(to) }),
    })),
    { key: "HARVEST", name: t("harvest"), days: showDay(harvestDate) },
  ];
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">{t("history")}</h2>
      <ol>
        {rows.map(({ key, name, days }, index) => {
          const isLast = index === rows.length - 1;
          return (
            <li key={key} className="relative flex gap-3 pb-3 last:pb-0">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="absolute start-[0.3125rem] top-3 h-full w-0.5 bg-line"
                />
              )}
              <span
                aria-hidden="true"
                className={`relative mt-1.5 size-3 shrink-0 rounded-full ${isLast ? "bg-lime" : "bg-field"}`}
              />
              <div>
                <p className="font-semibold">{name}</p>
                <p className="text-sm text-muted">{days}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
