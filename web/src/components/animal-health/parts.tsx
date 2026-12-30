"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import type { CareSummary, HerdHealth, HerdWithdrawal } from "@/lib/api";

export const alertStyle =
  "rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-pretty";

const noticeLink =
  "-mb-2 inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline";

/** Under the name of a herd in a list: what is urgent, in a few words. */
export function HealthLine({ health }: { health: HerdHealth }) {
  const t = useTranslations("AnimalHealth");
  const { withdrawals, mortality, sick } = health;
  const lines = [
    mortality && t("mortalityShort"),
    withdrawals.length > 0 &&
      t("withheld", {
        products: withdrawals.map(({ product }) => product).join("_"),
      }),
  ].filter(Boolean);
  if (lines.length === 0 && sick.length > 0) lines.push(sick.join(", "));
  return lines.map((line) => (
    <span key={String(line)} className="block truncate text-sm text-alert">
      {line}
    </span>
  ));
}

/** What someone must know before doing anything with the herd. */
export function HealthNotices({ health }: { health: HerdHealth }) {
  const t = useTranslations("AnimalHealth");
  const format = useFormatter();
  const { mortality, withdrawals } = health;
  return (
    <>
      {mortality && (
        <div role="status" className={alertStyle}>
          <p className="text-base font-semibold text-alert">
            {t("mortality", { count: mortality.deaths })}
          </p>
          <p>
            {t("mortalityHint", {
              rate: format.number(mortality.rate, {
                style: "percent",
                maximumFractionDigits: 1,
              }),
            })}
          </p>
        </div>
      )}
      <WithdrawalNotice withdrawals={withdrawals} />
    </>
  );
}

/** What cannot be sold, until when, and because of which care. */
export function WithdrawalNotice(props: { withdrawals: HerdWithdrawal[] }) {
  const { withdrawals } = props;
  const t = useTranslations("AnimalHealth");
  const showDay = useShowDay();
  if (withdrawals.length === 0) return null;
  const lines = withdrawals.flatMap(linesOf);
  const cares = withdrawals
    .flatMap(({ care, animals }) =>
      animals.length > 0 ? animals.map((animal) => animal.care) : care,
    )
    .filter(
      ({ taskId }, index, all) =>
        all.findIndex((care) => care.taskId === taskId) === index,
    );
  return (
    <div role="status" className={alertStyle}>
      <p className="text-base font-semibold text-alert">{t("blocked")}</p>
      <ul>
        {lines.map(({ product, endDate, animals }) => (
          <li key={`${product} ${endDate}`}>
            <span className="font-semibold">
              {t(`until.${product}`, { day: showDay(endDate) })}
            </span>
            {animals.length > 0 && ` · ${tagsOf(animals)}`}
          </li>
        ))}
      </ul>
      {cares.map((care) => (
        <CareLink key={care.taskId} care={care} />
      ))}
    </div>
  );
}

/** One line for each day on which some animals can be sold again. */
function linesOf({ product, endDate, animals }: HerdWithdrawal) {
  if (animals.length === 0) return [{ product, endDate, animals }];
  const days = [...new Set(animals.map((animal) => animal.endDate))].sort();
  return days.map((day) => ({
    product,
    endDate: day,
    animals: animals.filter((animal) => animal.endDate === day),
  }));
}

const MAX_TAGS = 4;

function tagsOf(animals: HerdWithdrawal["animals"]) {
  const tags = animals.slice(0, MAX_TAGS).map(({ tagNumber }) => tagNumber);
  const others = animals.length - tags.length;
  return tags.join(", ") + (others > 0 ? ` +${others}` : "");
}

export function CareLink({ care }: { care: CareSummary }) {
  const t = useTranslations("AnimalHealth");
  const showDay = useShowDay();
  return (
    <Link href={`/interventions/${care.taskId}`} className={noticeLink}>
      {t("careOn", { title: care.title, day: showDay(care.treatedOn) })}
    </Link>
  );
}

/** For one animal: the periods of the others do not concern it. */
export function AnimalWithdrawals(props: { herdId: string; animalId: string }) {
  const { herdId, animalId } = props;
  const { health } = useFarmMap();
  const own = health.find((one) => one.herdId === herdId);
  const withdrawals = (own?.withdrawals ?? []).flatMap((withdrawal) => {
    const animal = withdrawal.animals.find(({ id }) => id === animalId);
    return animal
      ? {
          ...withdrawal,
          endDate: animal.endDate,
          care: animal.care,
          animals: [],
        }
      : [];
  });
  return <WithdrawalNotice withdrawals={withdrawals} />;
}

/** Before a sale or a slaughter: only the meat matters. */
export function SaleNotice({ herdId }: { herdId: string }) {
  const { health } = useFarmMap();
  const own = health.find((one) => one.herdId === herdId);
  return (
    <WithdrawalNotice
      withdrawals={(own?.withdrawals ?? []).filter(
        ({ product }) => product === "MEAT",
      )}
    />
  );
}
