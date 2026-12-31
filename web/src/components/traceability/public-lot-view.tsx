import { useTranslations } from "next-intl";
import { RegionMap } from "@/components/farm/region-map";
import { Fact } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { PageHeading } from "@/components/page-heading";
import { Caption, PortalView } from "@/components/portal-view";
import type { PublicAnimalLot, PublicCropLot, PublicLot } from "@/lib/api";
import { useAnimalProductName, useProductName } from "./use-product-name";

/** What a page shows, for a harvest as for eggs or milk. */
type Story = {
  product: string;
  /** When it was harvested, laid or milked. */
  days: { label: string; value: string };
  safety: { isRespected: boolean; title: string; text: string; hint: string };
  history: { title: string; steps: { name: string; days: string }[] };
};

export const PublicLotView = ({ lot }: { lot: PublicLot }) =>
  lot.kind === "CROP" ? <CropLot lot={lot} /> : <EggsOrMilk lot={lot} />;

function useShowPeriod() {
  const t = useTranslations("PublicLot");
  const showDay = useShowDay();
  return ({ from, to }: { from: string; to: string }) =>
    from === to
      ? showDay(from)
      : t("period", { from: showDay(from), to: showDay(to) });
}

function CropLot({ lot }: { lot: PublicCropLot }) {
  const t = useTranslations("PublicLot");
  const productName = useProductName();
  const showDay = useShowDay();
  const showPeriod = useShowPeriod();
  const { harvestDate, isDarRespected, treatment, steps } = lot;
  const harvested = showDay(harvestDate);
  return (
    <View
      lot={lot}
      story={{
        product: productName(lot.cropCode),
        days: { label: t("harvested"), value: harvested },
        safety: {
          isRespected: isDarRespected,
          title: t(isDarRespected ? "respected" : "notRespected"),
          text: treatment
            ? t(isDarRespected ? "treated" : "tooEarly", {
                treatedOn: showDay(treatment.treatedOn),
                endDate: showDay(treatment.endDate),
              })
            : t("noTreatment"),
          hint: t("explain"),
        },
        history: {
          title: t("history"),
          steps: [
            ...steps.map(({ type, count, ...days }) => ({
              name: t(`steps.${type}`, { count }),
              days: showPeriod(days),
            })),
            { name: t("harvest"), days: harvested },
          ],
        },
      }}
    />
  );
}

function EggsOrMilk({ lot }: { lot: PublicAnimalLot }) {
  const t = useTranslations("PublicLot.animal");
  const productName = useAnimalProductName();
  const showDay = useShowDay();
  const showPeriod = useShowPeriod();
  const { type, firstDay, lastDay, treatment, steps } = lot;
  const isRespected = lot.isWithdrawalRespected;
  const days = showPeriod({ from: firstDay, to: lastDay });
  // Respected although it was not over: the milk of the treated animal was left out.
  const isSetAside = isRespected && treatment && treatment.endDate > firstDay;
  return (
    <View
      lot={lot}
      story={{
        product: productName(type, lot.species),
        days: { label: t(`days.${type}`), value: days },
        safety: {
          isRespected,
          title: t(isRespected ? "respected" : "notRespected"),
          text: treatment
            ? t(
                !isRespected
                  ? "tooEarly"
                  : isSetAside
                    ? "setAside"
                    : `treated.${type}`,
                {
                  treatedOn: showDay(treatment.treatedOn),
                  endDate: showDay(treatment.endDate),
                },
              )
            : t("noTreatment"),
          hint: t("explain"),
        },
        history: {
          title: t("history"),
          steps: [
            ...steps.map(({ type, count, ...days }) => ({
              name: t(`steps.${type}`, { count }),
              days: showPeriod(days),
            })),
            { name: t(`last.${type}`), days },
          ],
        },
      }}
    />
  );
}

/** What a buyer learns from a lot: where it comes from, its treatments and its history. */
function View({ lot, story }: { lot: PublicLot; story: Story }) {
  const t = useTranslations("PublicLot");
  const tRegions = useTranslations("Regions");
  const region = tRegions(lot.region);
  const { product, days, safety, history } = story;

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
        <Safety safety={safety} />
        <dl className="divide-y divide-line border-y border-line">
          <Fact label={days.label}>{days.value}</Fact>
          <Fact label={t("quality")}>{lot.qualityGrade}</Fact>
          <Fact label={t("code")}>
            <span className="tabular-nums">{lot.lotCode}</span>
          </Fact>
        </dl>
        <History history={history} />
        <p className="text-sm text-pretty text-muted">{t("source")}</p>
      </article>
    </PortalView>
  );
}

function Safety({ safety }: { safety: Story["safety"] }) {
  const { isRespected, title, text, hint } = safety;
  return (
    <section
      className={`flex gap-3 rounded-2xl border px-4 py-3 ${isRespected ? "border-lime/40 bg-lime/10" : "border-alert/40 bg-alert/10"}`}
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className={`mt-0.5 size-6 shrink-0 fill-none stroke-2 ${isRespected ? "stroke-lime" : "stroke-alert"}`}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9.5" />
        <path d={isRespected ? "M7.5 12.5l3 3 6-6.5" : "M12 7v6M12 16.5v.01"} />
      </svg>
      <div className="min-w-0">
        <h2
          className={`text-lg font-bold ${isRespected ? "text-lime" : "text-alert"}`}
        >
          {title}
        </h2>
        <p className="text-sm text-pretty">{text}</p>
        <p className="mt-1 text-sm text-pretty text-muted">{hint}</p>
      </div>
    </section>
  );
}

function History({ history }: { history: Story["history"] }) {
  const { title, steps } = history;
  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      <ol>
        {steps.map(({ name, days }, index) => {
          const isLast = index === steps.length - 1;
          return (
            <li key={name} className="relative flex gap-3 pb-3 last:pb-0">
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
