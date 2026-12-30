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
import type { HarvestLot } from "@/lib/api";
import type { QrCode } from "@/lib/public-lots";
import { downloadQr } from "./download-qr";
import { useProductName } from "./use-product-name";

/** Labels on an A4 sheet, for the crates of a lot. */
const SHEET = 12;

const noticeStyle =
  "rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-pretty";

export function LotQr({ lot, qr }: { lot: HarvestLot; qr: QrCode }) {
  const t = useTranslations("LotQr");
  const productName = useProductName();
  const { id, lotCode, parcelId, brokenDar } = lot;
  const [labels, setLabels] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);
  useShowPlace({ parcelId, herdId: null });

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
        subtitle={productName(lot.cropCode)}
        exit={`/recoltes/${id}`}
        exitLabel={t("back")}
      />
      {brokenDar && <p className={noticeStyle}>{t("brokenDar")}</p>}
      {qr.isLocal && <p className={noticeStyle}>{t("local")}</p>}
      <div className="mx-auto w-52 rounded-2xl bg-white p-1 pb-3 text-center text-black">
        <QrImage qr={qr} label={t("image", { code: lotCode })} />
        <p className="font-bold tracking-wide tabular-nums">{lotCode}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-x-5">
        <a
          href={`/lot/${lotCode}`}
          target="_blank"
          className="inline-flex min-h-9 items-center font-semibold text-lime underline-offset-4 hover:underline"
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
      {labels > 0 && <Labels lot={lot} qr={qr} count={labels} />}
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
function Labels(props: { lot: HarvestLot; qr: QrCode; count: number }) {
  const { lot, qr, count } = props;
  const t = useTranslations("LotQr");
  const tRegions = useTranslations("Regions");
  const productName = useProductName();
  const showDay = useShowDay();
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
          <p className="label-title">{productName(lot.cropCode)}</p>
          <p>{origin.filter(Boolean).join(" · ")}</p>
          <p>{t("harvested", { day: showDay(lot.harvestDate) })}</p>
          <QrImage qr={qr} />
          <p className="label-code">{lot.lotCode}</p>
        </div>
      ))}
    </div>,
    document.body,
  );
}
