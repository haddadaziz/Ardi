import { useFormatter, useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import type { SoilMeasure } from "@/lib/api";

/** A value of the analysis, against the range that suits the crop. */
export function MeasureGauge({ measure }: { measure: SoilMeasure }) {
  const t = useTranslations("Soil");
  const format = useFormatter();
  const { name, value, min, max, status, level } = measure;
  const show = (value: number) =>
    format.number(value, { maximumFractionDigits: 1 });

  return (
    <div data-soil={level ?? undefined} className="min-w-0">
      <dt className="truncate text-sm text-muted">{t(`measures.${name}`)}</dt>
      <dd>
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-lg font-bold tabular-nums">{show(value)}</span>
          <span className="text-xs text-muted">{t(`units.${name}`)}</span>
          {status && level && (
            <span
              className={`ms-auto text-xs font-semibold ${level === "GOOD" ? "text-muted" : "text-(--soil)"}`}
            >
              {t(`statuses.${name}.${status}`)}
            </span>
          )}
        </p>
        {status && (
          <>
            <div
              aria-hidden="true"
              className="soil-gauge my-1.5"
              style={placeOnGauge(measure)}
            />
            <p className="text-xs text-muted tabular-nums">
              {min !== null && max !== null
                ? t("target.between", { min: show(min), max: show(max) })
                : min !== null
                  ? t("target.above", { min: show(min) })
                  : t("target.below", { max: show(max!) })}
            </p>
          </>
        )}
      </dd>
    </div>
  );
}

/** The wanted range takes a third of the gauge, or half of it when it is open. */
function placeOnGauge({ value, min, max }: SoilMeasure): CSSProperties {
  const width = min !== null && max !== null ? max - min : (min ?? max!);
  const start = min === null || max === null ? 0 : min - width;
  const end = max === null || min === null ? width * 2 : max + width;
  const at = (position: number) =>
    `${Math.min(97, Math.max(3, ((position - start) / (end - start)) * 100))}%`;
  return {
    "--at": at(value),
    "--from": min === null ? "0%" : at(min),
    "--to": max === null ? "100%" : at(max),
  } as CSSProperties;
}
