"use client";

import { useTranslations } from "next-intl";
import { priceLabor } from "@/app/task-actions";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Suffix } from "@/components/stock/item-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Labor, Task } from "@/lib/api";
import { MissingTask, usePlaceName } from "./parts";
import { useShowPlace } from "./task-sheet";

/** Also for a finished task: a technician writes the hours without their price. */
export function LaborPriceForm({ task }: { task: Task | null }) {
  const { user } = useFarmMap();
  return task?.labor && user.role === "MANAGER" ? (
    <Form task={task} labor={task.labor} />
  ) : (
    <MissingTask />
  );
}

function Form({ task, labor }: { task: Task; labor: Labor }) {
  const t = useTranslations("TaskForm");
  const tTasks = useTranslations("Tasks");
  const placeName = usePlaceName();
  const { state, isPending, fieldErrors, formProps } = useForm(priceLabor);
  const { unit, quantity, unitCost } = labor;
  useShowPlace(task);
  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("laborPriceTitle")}
        subtitle={[
          task.title,
          placeName(task),
          tTasks(`laborUnits.${unit}`, { quantity }),
        ]
          .filter(Boolean)
          .join(" · ")}
        exit={`/interventions/${task.id}`}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="id" value={task.id} />
        <Field
          label={t(`laborPrices.${unit}`)}
          name="unitCost"
          type="number"
          inputMode="decimal"
          step={0.01}
          required
          min={0}
          max={100_000}
          defaultValue={unitCost ?? ""}
          error={fieldErrors.unitCost && t("errors.price")}
          adornment={<Suffix>DH</Suffix>}
        />
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : "save")}
        </Button>
      </form>
    </div>
  );
}
