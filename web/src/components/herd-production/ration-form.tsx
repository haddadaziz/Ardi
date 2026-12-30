"use client";

import { useTranslations } from "next-intl";
import { saveRation } from "@/app/herd-production-actions";
import { Missing } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Herd, HerdFeeding } from "@/lib/api";
import { FeedLines, NoFeed, useFeedLines } from "./feed-lines";

export function RationForm(props: {
  herdId: string;
  feeding: HerdFeeding | null;
}) {
  const { herds, user } = useFarmMap();
  const herd = herds.find(({ id }) => id === props.herdId);
  if (!herd || !props.feeding || user.role !== "MANAGER")
    return <Missing what="herd" />;
  return <Form herd={herd} feeding={props.feeding} />;
}

function Form({ herd, feeding }: { herd: Herd; feeding: HerdFeeding }) {
  const t = useTranslations("FeedingForm");
  const tLivestock = useTranslations("Livestock");
  const { stock } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveRation);
  const items = stock.filter(
    ({ category, isArchived }) => category === "FEED" && !isArchived,
  );
  const lines = useFeedLines(
    feeding.ration
      .filter(({ isArchived }) => !isArchived)
      .map(({ itemId, quantityPerDay }) => ({
        itemId,
        quantity: String(quantityPerDay),
      })),
  );
  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("rationTitle")}
        subtitle={`${herd.name} · ${tLivestock("animals", { count: herd.headcount })}`}
        exit={`/elevage/troupeaux/${herd.id}/alimentation`}
        exitLabel={t("cancel")}
      />
      {items.length === 0 ? (
        <NoFeed />
      ) : (
        <form {...formProps} className="space-y-3">
          <input type="hidden" name="herdId" value={herd.id} />
          <p className="text-sm text-pretty text-muted">{t("rationHint")}</p>
          <FeedLines
            {...lines}
            items={items}
            headcount={herd.headcount}
            days={1}
            fieldErrors={fieldErrors}
          />
          <FormAlert code={isPending ? undefined : state.errorCode} />
          <Button type="submit" pending={isPending}>
            {t(isPending ? "saving" : "save")}
          </Button>
        </form>
      )}
    </div>
  );
}
