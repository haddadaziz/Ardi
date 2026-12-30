"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Missing, Rows } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import type { Task } from "@/lib/api";
import { TaskRow } from "./parts";

type TaskHistoryProps = { parcelId?: string; herdId?: string; tasks: Task[] };

/** Everything planned and done on a parcel, or for a herd. */
export function TaskHistory({ parcelId, herdId, tasks }: TaskHistoryProps) {
  const t = useTranslations("Tasks");
  const { parcels, herds } = useFarmMap();
  const parcel = parcels.find(({ id }) => id === parcelId);
  const herd = herds.find(({ id }) => id === herdId);
  const target = parcel ?? herd;
  if (!target) return herdId ? <Missing what="herd" /> : <MissingParcel />;

  return (
    <article className="animate-rise space-y-3">
      <div className="space-y-3 px-5">
        <RotationHeader
          title={t("title")}
          subtitle={t("historyOf", { name: target.name })}
          exit={
            parcel
              ? `/parcelles/${target.id}`
              : `/elevage/troupeaux/${target.id}`
          }
          exitLabel={t("back")}
        />
        {!parcel?.isArchived && (
          <Link
            href={`/interventions/nouvelle?${parcel ? "parcelle" : "troupeau"}=${target.id}`}
            className={buttonStyle("primary")}
          >
            {t("plan")}
          </Link>
        )}
      </div>
      <div className="px-2">
        {tasks.length === 0 ? (
          <p className="px-3 text-muted">{t("noHistory")}</p>
        ) : (
          <Rows
            rows={tasks.map((task) => (
              <li key={task.id}>
                <TaskRow task={task} />
              </li>
            ))}
          />
        )}
      </div>
    </article>
  );
}
