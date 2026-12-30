"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { createParcel, updateParcel } from "@/app/parcel-actions";
import { type Draft, MIN_CORNERS } from "@/components/map/draft";
import { closeStyle, Icon } from "@/components/map/map-controls";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { IrrigationSystem, Parcel, SoilType } from "@/lib/api";
import { cornersOf, findProblem, hectaresOf } from "@/lib/geometry";
import { MissingParcel } from "./parcel-sheet";
import { PlaceSearch } from "./place-search";
import { useCropName } from "./use-crop-name";

const soils: SoilType[] = ["TIRS", "HAMRI", "DEHS", "RMEL", "HARCH", "BIAD"];
const irrigations: IrrigationSystem[] = [
  "DRIP",
  "SPRINKLER",
  "GRAVITY",
  "RAINFED",
];

export function EditParcel({ id }: { id: string }) {
  const { parcels } = useFarmMap();
  const parcel = parcels.find(
    (parcel) => parcel.id === id && !parcel.isArchived,
  );
  return parcel ? <ParcelEditor parcel={parcel} /> : <MissingParcel />;
}

/** First the outline on the map, then the form. Both can still change until the end. */
export function ParcelEditor({ parcel }: { parcel?: Parcel }) {
  const { draft, changeDraft } = useFarmMap();
  const router = useRouter();

  const start = useEffectEvent(() =>
    changeDraft({
      type: "start",
      corners: parcel && cornersOf(parcel.polygon),
    }),
  );
  useEffect(() => {
    start();
    return () => changeDraft({ type: "stop" });
  }, [changeDraft]);

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (!draft || isTyping(event.target)) return;
    const { corners, isClosed, activeCorner } = draft;
    if (event.key === "Escape") {
      if (activeCorner !== null) changeDraft({ type: "choose", index: null });
      else router.push(parcel ? `/parcelles/${parcel.id}` : "/");
    } else if (event.key === "Backspace" || event.key === "Delete") {
      const index = isClosed ? activeCorner : corners.length - 1;
      if (index !== null) changeDraft({ type: "remove", index });
    } else if (
      event.key === "Enter" &&
      !isClosed &&
      event.target === document.body
    ) {
      changeDraft({ type: "close" });
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  if (!draft) return null;
  return draft.isClosed ? (
    <ParcelForm draft={draft} parcel={parcel} />
  ) : (
    <DrawingSteps draft={draft} />
  );
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLSelectElement;

function DrawingSteps({ draft }: { draft: Draft }) {
  const t = useTranslations("Draw");
  const { changeDraft } = useFarmMap();
  const { corners } = draft;
  const problem = findProblem(corners, false);
  const missing = MIN_CORNERS - corners.length;
  const help =
    corners.length === 0
      ? t("start")
      : missing > 0
        ? t("more", { count: missing })
        : t("ready");

  return (
    <div className="animate-rise space-y-4 px-5">
      <div className="flex items-start justify-between gap-3">
        <PageHeading title={t("title")} subtitle={help} />
        <CancelLink href="/" />
      </div>
      {corners.length === 0 ? <PlaceSearch /> : <AreaCounter draft={draft} />}
      {problem && (
        <p role="alert" className="animate-reveal text-alert">
          {t(problem)}
        </p>
      )}
      {corners.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            onClick={() =>
              changeDraft({ type: "remove", index: corners.length - 1 })
            }
          >
            {t("undo")}
          </Button>
          <Button
            onClick={() => changeDraft({ type: "close" })}
            disabled={missing > 0 || problem !== null}
            className="disabled:cursor-default disabled:opacity-40"
          >
            {t("finish")}
          </Button>
        </div>
      )}
    </div>
  );
}

function AreaCounter({ draft }: { draft: Draft }) {
  const t = useTranslations("Parcels");
  const format = useFormatter();
  const area = format.number(hectaresOf(draft.corners), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return (
    <p className="text-4xl font-bold tracking-tight text-lime tabular-nums rtl:tracking-normal">
      {t("area", { area })}
    </p>
  );
}

function ParcelForm({ draft, parcel }: { draft: Draft; parcel?: Parcel }) {
  const t = useTranslations("ParcelForm");
  const tDraw = useTranslations("Draw");
  const tSoils = useTranslations("SoilTypes");
  const tIrrigation = useTranslations("Irrigation");
  const cropName = useCropName();
  const { crops, changeDraft } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(
    parcel ? updateParcel : createParcel,
  );
  const [crop, setCrop] = useState(parcel?.crop?.code ?? "");
  const { corners, activeCorner } = draft;
  const problem = findProblem(corners, true);
  const canRemove = activeCorner !== null && corners.length > MIN_CORNERS;
  const submitLabel = parcel
    ? isPending
      ? "saving"
      : "save"
    : isPending
      ? "creating"
      : "create";

  return (
    <div className="animate-rise px-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight rtl:tracking-normal">
          {t(parcel ? "editTitle" : "createTitle")}
        </h2>
        <CancelLink href={parcel ? `/parcelles/${parcel.id}` : "/"} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <AreaCounter draft={draft} />
        {canRemove ? (
          <SmallButton
            onClick={() => changeDraft({ type: "remove", index: activeCorner })}
          >
            {tDraw("removeCorner")}
          </SmallButton>
        ) : (
          <SmallButton onClick={() => changeDraft({ type: "start" })}>
            {tDraw("redraw")}
          </SmallButton>
        )}
      </div>
      <p
        role={problem ? "alert" : undefined}
        className={`text-sm text-pretty ${problem ? "text-alert" : "text-muted max-lg:hidden"}`}
      >
        {tDraw(problem ?? "adjust")}
      </p>

      <form {...formProps} className="mt-3 space-y-3">
        {parcel && <input type="hidden" name="id" value={parcel.id} />}
        <input type="hidden" name="corners" value={JSON.stringify(corners)} />
        <Field
          label={t("name")}
          name="name"
          placeholder={t("namePlaceholder")}
          autoComplete="off"
          required
          minLength={2}
          maxLength={60}
          defaultValue={parcel?.name}
          error={fieldErrors.name && t("errors.name")}
        />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("crop")}
            name="crop"
            value={crop}
            onChange={(event) => setCrop(event.target.value)}
          >
            <option value="">{t("noCrop")}</option>
            {crops
              .map(({ code }) => ({ code, name: cropName(code) }))
              .sort((a, b) => a.name.localeCompare(b.name))
              .map(({ code, name }) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
          </SelectField>
          <Field
            label={t("sowingDate")}
            name="sowingDate"
            type="date"
            min="1900-01-01"
            required={crop !== ""}
            disabled={crop === ""}
            defaultValue={parcel?.crop?.sowingDate}
            aria-label={t("sowingDate")}
            error={
              crop && fieldErrors.sowingDate
                ? t("errors.sowingDate")
                : undefined
            }
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("soil")}
            name="soilType"
            required
            defaultValue={parcel?.soilType ?? ""}
            error={fieldErrors.soilType && t("errors.soilType")}
          >
            <option value="" disabled>
              {t("soilPlaceholder")}
            </option>
            {soils.map((soil) => (
              <option key={soil} value={soil}>
                {tSoils(soil)}
              </option>
            ))}
          </SelectField>
          <SelectField
            isNarrow
            label={t("irrigation")}
            name="irrigationSystem"
            required
            defaultValue={parcel?.irrigationSystem ?? ""}
            error={fieldErrors.irrigationSystem && t("errors.irrigationSystem")}
          >
            <option value="" disabled>
              {t("irrigationPlaceholder")}
            </option>
            {irrigations.map((system) => (
              <option key={system} value={system}>
                {tIrrigation(system)}
              </option>
            ))}
          </SelectField>
        </div>
        {fieldErrors.polygon && !problem && (
          <p role="alert" className="text-alert">
            {t("errors.polygon")}
          </p>
        )}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button
          type="submit"
          pending={isPending}
          disabled={problem !== null}
          className="disabled:cursor-default disabled:opacity-40"
        >
          {t(submitLabel)}
        </Button>
      </form>
    </div>
  );
}

function SmallButton(props: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="min-h-9 cursor-pointer rounded-xl text-sm font-semibold text-lime underline-offset-4 hover:underline"
    >
      {props.children}
    </button>
  );
}

function CancelLink({ href }: { href: string }) {
  const t = useTranslations("Draw");
  return (
    <Link
      href={href}
      aria-label={t("cancel")}
      title={t("cancel")}
      className={closeStyle}
    >
      <Icon path="M6 6l12 12M18 6L6 18" />
    </Link>
  );
}
