"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { moveTask, removeTask } from "@/app/task-actions";
import { DarNotice } from "@/components/harvests/parts";
import { Fact, linkStyle, Remove } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { useAmounts } from "@/components/stock/use-amounts";
import { Button, buttonStyle } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { TaskWeather } from "@/components/weather/task-weather";
import type { Labor, Task } from "@/lib/api";
import { isLate, isOpen, roundDose } from "@/lib/tasks";
import { MissingTask, StatusName, usePlaceName } from "./parts";
import { isCare } from "./task-types";

export function TaskSheet({ task }: { task: Task | null }) {
  return task ? <Sheet key={task.id} task={task} /> : <MissingTask />;
}

/** Shows on the map where the task takes place, while its page is open. */
export function useShowPlace({
  parcelId,
  herdId,
}: Pick<Task, "parcelId" | "herdId">) {
  const { showPlace } = useFarmMap();
  useEffect(() => {
    showPlace({ parcelId, herdId });
    return () => showPlace(null);
  }, [showPlace, parcelId, herdId]);
}

function Sheet({ task }: { task: Task }) {
  const t = useTranslations("Tasks");
  const showDay = useShowDay();
  const placeName = usePlaceName();
  const { showMoney, showQuantity } = useAmounts();
  const { parcels } = useFarmMap();
  const { id, title, type, status, parcelId, herdId, assignedTo } = task;
  const { completedOn, scheduledDate, labor, notes, inputs } = task;
  const { animals, dosage, durationDays, withdrawal, reminder } = task;
  const { waterVolumeM3, darDays, darEndDate, totalCost } = task;
  useShowPlace(task);
  const parcel = parcels.find(({ id }) => id === parcelId);
  const isArchived = parcel?.isArchived ?? false;

  return (
    <article className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={title}
        subtitle={t(`types.${type}`)}
        exit="/interventions"
        exitLabel={t("back")}
      />
      <div className="flex items-center justify-between gap-3">
        <div aria-live="polite" className="text-lg">
          {(status !== "TODO" || !isLate(task)) && (
            <StatusName status={status} />
          )}
          {isLate(task) && (
            <span
              className={`font-semibold text-alert ${status === "TODO" ? "" : "text-sm"}`}
            >
              {t("late")}
            </span>
          )}
        </div>
        {isOpen(task) && !isArchived && (
          <Link
            href={`/interventions/${id}/modifier`}
            className={`${linkStyle} font-semibold`}
          >
            {t("edit")}
          </Link>
        )}
      </div>
      {isOpen(task) && <TaskWeather id={id} />}
      {isOpen(task) && type === "HARVEST" && parcel?.dar && (
        <DarNotice dar={parcel.dar} />
      )}
      <dl className="divide-y divide-line border-y border-line">
        <Fact label={t("where")}>
          <Link
            href={
              parcelId
                ? `/parcelles/${parcelId}`
                : `/elevage/troupeaux/${herdId}`
            }
            className={linkStyle}
          >
            {placeName(task)}
          </Link>
        </Fact>
        <Fact label={t(completedOn ? "done" : "scheduled")}>
          {showDay(completedOn ?? scheduledDate)}
        </Fact>
        <Fact label={t("assignee")}>{assignedTo.fullName}</Fact>
        {waterVolumeM3 !== null && (
          <Fact label={t("water")}>
            {t("waterVolume", { volume: waterVolumeM3 })}
          </Fact>
        )}
        {darDays !== null && (
          <Fact label={t("dar")}>{t("days", { count: darDays })}</Fact>
        )}
        {darEndDate && (
          <Fact label={t("harvestFrom")}>{showDay(darEndDate)}</Fact>
        )}
        {animals.length > 0 && (
          <Fact label={t("treated")}>
            <Treated animals={animals} />
          </Fact>
        )}
        {dosage && <Fact label={t("dosage")}>{dosage}</Fact>}
        {durationDays !== null && (
          <Fact label={t(type === "FEEDING" ? "feedDays" : "duration")}>
            {t("days", { count: durationDays })}
          </Fact>
        )}
        {withdrawal && (
          <Fact label={t("withdrawal")}>
            <WithdrawalDays task={task} />
          </Fact>
        )}
        {reminder && (
          <Fact label={t("reminder")}>
            <Link href={`/interventions/${reminder.id}`} className={linkStyle}>
              {showDay(reminder.scheduledDate)}
            </Link>
          </Fact>
        )}
        {labor && (
          <Fact label={t("labor")}>
            <LaborCost task={task} labor={labor} />
          </Fact>
        )}
        {notes && <Fact label={t("notes")}>{notes}</Fact>}
      </dl>
      {inputs.length > 0 && (
        <section>
          <h2 className="text-sm text-muted">
            {t(status === "COMPLETED" ? "used" : "planned", {
              isCare: String(isCare(type)),
            })}
          </h2>
          <ul className="divide-y divide-line">
            {inputs.map((input) => (
              <li
                key={input.itemId}
                className="flex flex-wrap items-start justify-between gap-x-3 py-2"
              >
                <div className="min-w-0 grow basis-0">
                  <Link
                    href={`/stocks/${input.itemId}`}
                    className="font-semibold wrap-anywhere underline-offset-4 hover:underline"
                  >
                    {input.name}
                  </Link>
                  {isOpen(task) && <Shortage input={input} />}
                </div>
                <div className="shrink-0 text-end tabular-nums">
                  <p className="font-semibold">
                    {showQuantity(input.quantity, input.unit)}
                  </p>
                  <p className="text-sm text-muted">
                    {input.cost !== null
                      ? showMoney(input.cost)
                      : input.dosePerHectare !== null &&
                        t("perHectare", {
                          quantity: showQuantity(
                            roundDose(input.dosePerHectare),
                            input.unit,
                          ),
                        })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {totalCost !== null && (
        <p className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
          <span className="text-muted">{t("total")}</span>
          <span className="text-2xl font-bold text-lime tabular-nums">
            {showMoney(totalCost)}
          </span>
        </p>
      )}
      {status === "COMPLETED" && type === "HARVEST" && !isArchived && (
        <Link
          href={`/recoltes/nouvelle?parcelle=${parcelId}&date=${completedOn}`}
          className={buttonStyle("primary")}
        >
          {t("declareLot")}
        </Link>
      )}
      <Actions task={task} isArchived={isArchived} />
    </article>
  );
}

/** Only the manager sees what it costs, and writes the price that is missing. */
function LaborCost({ task, labor }: { task: Task; labor: Labor }) {
  const t = useTranslations("Tasks");
  const { user } = useFarmMap();
  const { showMoney } = useAmounts();
  const { unit, quantity, unitCost } = labor;
  const amount = t(`laborUnits.${unit}`, { quantity });
  if (user.role !== "MANAGER") return amount;
  const isPriced = task.laborCost !== null && unitCost !== null;
  return (
    <>
      {isPriced ? showMoney(task.laborCost!) : amount}
      {isPriced && (
        <span className="block text-sm font-normal text-muted">
          {t("laborDetail", { amount, price: showMoney(unitCost) })}
        </span>
      )}
      <span className="block text-sm">
        <Link
          href={`/interventions/${task.id}/main-d-oeuvre`}
          className={linkStyle}
        >
          {t(isPriced ? "editPrice" : "addPrice")}
        </Link>
      </span>
    </>
  );
}

/** A long list of animals would hide the rest of the page. */
const MAX_TAGS = 6;

function Treated({ animals }: Pick<Task, "animals">) {
  const t = useTranslations("Livestock");
  return animals.length > MAX_TAGS
    ? t("animals", { count: animals.length })
    : animals.map(({ tagNumber }) => tagNumber).join(", ");
}

/** How long each product waits, then until when once the care is done. */
function WithdrawalDays({ task }: { task: Task }) {
  const t = useTranslations("Tasks");
  const showDay = useShowDay();
  const { withdrawal, withdrawalEnds } = task;
  const rows = [
    ["MEAT", withdrawal!.meatDays, withdrawalEnds?.meat],
    ["MILK", withdrawal!.milkDays, withdrawalEnds?.milk],
    ["EGG", withdrawal!.eggDays, withdrawalEnds?.egg],
  ] as const;
  return rows.map(
    ([product, days, end]) =>
      days !== null && (
        <span key={product} className="block">
          {t(`products.${product}`, { count: days })}
          {end && days > 0 && (
            <span className="block text-sm font-normal text-muted">
              {t("sellFrom", { day: showDay(end) })}
            </span>
          )}
        </span>
      ),
  );
}

/** Seen before leaving for the field, not once the work is done. */
function Shortage({ input }: { input: Task["inputs"][number] }) {
  const t = useTranslations("Tasks");
  const { showQuantity } = useAmounts();
  const { stock } = useFarmMap();
  const left = stock.find(({ id }) => id === input.itemId)?.quantity ?? 0;
  if (left >= input.quantity) return null;
  return (
    <p className="text-sm text-pretty text-alert">
      {left > 0
        ? t("missingStock", { quantity: showQuantity(left, input.unit) })
        : t("noStock")}
    </p>
  );
}

function Actions({ task, isArchived }: { task: Task; isArchived: boolean }) {
  const t = useTranslations("Tasks");
  const { user } = useFarmMap();
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();
  const { id, status } = task;
  const isManager = user.role === "MANAGER";

  if (isOpen(task)) {
    return (
      <div className="space-y-3">
        <FormAlert code={errorCode} />
        {!isArchived && (
          <div
            className={status === "TODO" ? "grid grid-cols-2 gap-3" : undefined}
          >
            {status === "TODO" && (
              <Button
                variant="outline"
                pending={isPending}
                onClick={() =>
                  startTransition(async () =>
                    setErrorCode(await moveTask(id, "start")),
                  )
                }
              >
                {t("start")}
              </Button>
            )}
            <Link
              href={`/interventions/${id}/terminer`}
              className={buttonStyle("primary")}
            >
              {t("finish")}
            </Link>
          </div>
        )}
        <Remove
          key="cancel"
          isSmall
          label={t("cancel")}
          question={t("cancelQuestion")}
          hint={t("cancelHint")}
          action={() => moveTask(id, "cancel")}
        />
      </div>
    );
  }
  if (status === "COMPLETED") {
    return (
      isManager && (
        <Remove
          key="reopen"
          isSmall
          label={t("reopen")}
          question={t("reopenQuestion")}
          hint={t("reopenHint")}
          action={() => moveTask(id, "reopen")}
        />
      )
    );
  }
  return (
    <div className="space-y-3">
      <FormAlert code={errorCode} />
      <Button
        variant="outline"
        pending={isPending}
        onClick={() =>
          startTransition(async () =>
            setErrorCode(await moveTask(id, "reopen")),
          )
        }
      >
        {t("reopen")}
      </Button>
      {isManager && (
        <Remove
          key="remove"
          isSmall
          label={t("remove")}
          question={t("removeQuestion")}
          hint={t("removeHint")}
          action={() => removeTask(id)}
        />
      )}
    </div>
  );
}
