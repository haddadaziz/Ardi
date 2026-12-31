"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { useShowPlace } from "@/components/tasks/task-sheet";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { FormAlert } from "@/components/ui/form-alert";
import type { AnimalLot, HarvestLot } from "@/lib/api";
import type { QrCode } from "@/lib/public-lots";
import { downloadQr } from "./download-qr";
import { useLotOrigin } from "@/components/animal-lots/parts";
import { useProductName } from "./use-product-name";

/** Labels on an A4 sheet, for the crates of a lot. */
const SHEET = 12;

const noticeStyle =
  "rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-pretty";

/** What is printed under the QR code, whatever the product. */
type Label = { lotCode: string; product: string; days: string };

export function LotQr({ lot, qr }: { lot: HarvestLot; qr: QrCode }) {
  const t = useTranslations("LotQr");
  const productName = useProductName();
  const showDay = useShowDay();
  const { id, lotCode, parcelId, cropCode, harvestDate, brokenDar } = lot;
  useShowPlace({ parcelId, herdId: null });
  return (
    <QrPage
      label={{
        lotCode,
        product: productName(cropCode),
        days: t("harvested", { day: showDay(harvestDate) }),
      }}
      qr={qr}
      exit={`/recoltes/${id}`}
      warning={brokenDar && t("brokenDar")}
    />
  );
}

export function AnimalLotQr({ lot, qr }: { lot: AnimalLot; qr: QrCode }) {
  const t = useTranslations("LotQr");
  const showDay = useShowDay();
  const { product } = useLotOrigin()(lot);
  const { id, lotCode, herdId, type, firstDay, lastDay } = lot;
  useShowPlace({ parcelId: null, herdId });
  return (
    <QrPage
      label={{
        lotCode,
        product,
        days:
          firstDay === lastDay
            ? t(`onDay.${type}`, { day: showDay(firstDay) })
            : t(`onDays.${type}`, {
                from: showDay(firstDay),
                to: showDay(lastDay),
              }),
      }}
      qr={qr}
      exit={`/elevage/lots/${id}`}
      warning={lot.brokenWithdrawal && t("brokenWithdrawal")}
    />
  );
}

function QrPage(props: {
  label: Label;
  qr: QrCode;
  exit: string;
  warning: string | null;
}) {
  const { label, qr, exit, warning } = props;
  const { lotCode, product } = label;
  const t = useTranslations("LotQr");
  const [labels, setLabels] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);

  /** The labels must be in the page before the browser reads it. */
  function print(count: number) {
    flushSync(() => setLabels(count));
    window.print();
  }

  async function download() {
    setHasFailed(false);
    try {
      await downloadQr(qr, lotCode);
    } catch {
      setHasFailed(true);
    }
  }

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={product}
        exit={exit}
        exitLabel={t("back")}
      />
      {warning && <p className={noticeStyle}>{warning}</p>}
      {qr.isLocal && <p className={noticeStyle}>{t("local")}</p>}
      <div className="mx-auto w-52 rounded-2xl bg-white p-1 pb-3 text-center text-black">
        <QrImage qr={qr} label={t("image", { code: lotCode })} />
        <p className="font-bold tracking-wide tabular-nums">{lotCode}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-x-5">
        <a
          href={`/lot/${lotCode}`}
          target="_blank"
          className="inline-flex min-h-9 max-lg:min-h-11 items-center font-semibold text-lime underline-offset-4 hover:underline"
        >
          {t("open")}
        </a>
        <CopyButton label={t("copy")} getText={() => qr.url} />
      </div>
      <FormAlert code={hasFailed ? "DOWNLOAD_FAILED" : undefined} />
      <Button onClick={download}>{t("download")}</Button>
      <fieldset>
        <legend className="mb-1 font-semibold">{t("print")}</legend>
        <div className="grid grid-cols-2 gap-3">
          {[1, SHEET].map((count) => (
            <Button key={count} variant="outline" onClick={() => print(count)}>
              {t("labels", { count })}
            </Button>
          ))}
        </div>
      </fieldset>
      {labels > 0 && <Labels label={label} qr={qr} count={labels} />}
    </div>
  );
}

function QrImage({ qr, label }: { qr: QrCode; label?: string }) {
  return (
    <svg
      viewBox={`0 0 ${qr.size} ${qr.size}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={!label}
      shapeRendering="crispEdges"
      className="w-full"
    >
      <path d={qr.path} />
    </svg>
  );
}

/** Beside the page and only on paper, see .labels in globals.css. */
function Labels(props: { label: Label; qr: QrCode; count: number }) {
  const { label, qr, count } = props;
  const tRegions = useTranslations("Regions");
  const { farm } = useFarmMap();
  // As on the public page: the name of a single farm is often the one of a person.
  const origin = [
    farm.type === "COOPERATIVE" && farm.name,
    tRegions(farm.region),
  ];
  return createPortal(
    <div aria-hidden="true" className="labels" data-single={count === 1}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="label">
          <p className="label-title">{label.product}</p>
          <p>{origin.filter(Boolean).join(" · ")}</p>
          <p>{label.days}</p>
          <QrImage qr={qr} />
          <p className="label-code">{label.lotCode}</p>
        </div>
      ))}
    </div>,
    document.body,
  );
}
