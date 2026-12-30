"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { distributeFeed } from "@/app/herd-production-actions";
import { alertStyle } from "@/components/animal-health/parts";
import { Missing } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Suffix } from "@/components/stock/item-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Herd, HerdFeeding } from "@/lib/api";
import { FeedLines, NoFeed, round, useFeedLines } from "./feed-lines";

type DistributionFormProps = {
  herdId: string;
  feeding: HerdFeeding | null;
  today: string;
};

export function DistributionForm(props: DistributionFormProps) {
  const { herdId, feeding, today } = props;
  const { herds } = useFarmMap();
  const herd = herds.find(({ id }) => id === herdId);
  if (!herd || !feeding) return <Missing what="herd" />;
  return <Form herd={herd} feeding={feeding} today={today} />;
}

function Form(props: { herd: Herd; feeding: HerdFeeding; today: string }) {
  const { herd, feeding, today } = props;
  const t = useTranslations("FeedingForm");
  const tLivestock = useTranslations("Livestock");
  const showDay = useShowDay();
  const { stock, user } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(distributeFeed);
  const items = stock.filter(
    ({ category, isArchived }) => category === "FEED" && !isArchived,
  );
  const ration = feeding.ration.filter(({ isArchived }) => !isArchived);
  // The same rhythm as the last time.
  const [days, setDays] = useState(
    String(feeding.distributions.at(0)?.days ?? 1),
  );
  const [date, setDate] = useState(today);
  const quantityFor = (itemId: string, days: number) => {
    const line = ration.find((line) => line.itemId === itemId);
    return line && days > 0 ? String(round(line.quantityPerDay * days)) : null;
  };
  const lines = useFeedLines(
    ration.map(({ itemId }) => ({
      itemId,
      quantity: quantityFor(itemId, Number(days)) ?? "",
    })),
  );
  const isFed = feeding.fedUntil !== null && feeding.fedUntil >= date;

  function changeDays(value: string) {
    setDays(value);
    // A quantity corrected by hand stays as it is.
    lines.setLines((lines) =>
      lines.map((line) =>
        line.quantity === quantityFor(line.itemId, Number(days))
          ? {
              ...line,
              quantity:
                quantityFor(line.itemId, Number(value)) ?? line.quantity,
            }
          : line,
      ),
    );
  }

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={`${herd.name} · ${tLivestock("animals", { count: herd.headcount })}`}
        exit={`/elevage/troupeaux/${herd.id}/alimentation`}
        exitLabel={t("cancel")}
      />
      {items.length === 0 ? (
        <NoFeed />
      ) : (
        <form {...formProps} className="space-y-3">
          <input type="hidden" name="herdId" value={herd.id} />
          <input type="hidden" name="assignedToId" value={user.id} />
          <input
            type="hidden"
            name="title"
            value={t("taskTitle", { days: Number(days) || 1 })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t("date")}
              name="date"
              type="date"
              required
              min="1950-01-01"
              max={today}
              value={date}
              onChange={(event) => setDate(event.target.value)}
              error={fieldErrors.date && t("errors.invalid")}
            />
            <Field
              label={t("duration")}
              name="days"
              type="number"
              inputMode="numeric"
              step={1}
              required
              min={1}
              max={365}
              value={days}
              onChange={(event) => changeDays(event.target.value)}
              error={fieldErrors.days && t("errors.invalid")}
              adornment={<Suffix>{t("days")}</Suffix>}
            />
          </div>
          {isFed && (
            <p role="status" className={alertStyle}>
              {t("alreadyFed", { day: showDay(feeding.fedUntil!) })}
            </p>
          )}
          <FeedLines
            {...lines}
            items={items}
            headcount={herd.headcount}
            days={Number(days)}
            isGiven
            fieldErrors={fieldErrors}
          />
          <Field
            label={t("notes")}
            name="notes"
            autoComplete="off"
            maxLength={500}
            placeholder={t("optional")}
          />
          <FormAlert code={isPending ? undefined : state.errorCode} />
          <Button type="submit" pending={isPending}>
            {t(isPending ? "saving" : "give")}
          </Button>
        </form>
      )}
    </div>
  );
}
