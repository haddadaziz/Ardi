"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

type MapControlsProps = {
  notice: "noKey" | "keyRefused" | "slow" | "unavailable" | null;
  onCloseNotice: () => void;
  hasImagery: boolean;
  canTilt: boolean;
  hasSoil: boolean;
  isSoilShown: boolean;
  onShowSoil: () => void;
  is3D: boolean;
  onTilt: () => void;
  onZoom: (steps: number) => void;
};

export function MapControls(props: MapControlsProps) {
  const t = useTranslations("Map");
  const { notice } = props;

  return (
    <>
      <div className="map-controls absolute z-1 flex flex-col gap-2">
        {props.canTilt && notice !== "unavailable" && (
          <ControlButton
            label={t(props.is3D ? "view2d" : "view3d")}
            onClick={props.onTilt}
            isActive={props.is3D}
          >
            <span aria-hidden="true" className="text-sm font-bold">
              3D
            </span>
          </ControlButton>
        )}
        {props.hasSoil && notice !== "unavailable" && (
          <ControlButton
            label={t(props.isSoilShown ? "hideSoil" : "showSoil")}
            onClick={props.onShowSoil}
            isActive={props.isSoilShown}
          >
            {/* A plant above the layers of the soil. */}
            <Icon path="M12 11V6M12 8c0-3 2-5 5-5 0 3-2 5-5 5ZM12 9C12 7 10 5 7 5c0 3 2 4 5 4ZM3 12h18M3 16.5h18M3 21h18" />
          </ControlButton>
        )}
        <div className="flex flex-col overflow-hidden rounded-2xl max-lg:hidden">
          <ControlButton
            label={t("zoomIn")}
            onClick={() => props.onZoom(1)}
            isJoined
          >
            <Icon path="M12 5v14M5 12h14" />
          </ControlButton>
          <ControlButton
            label={t("zoomOut")}
            onClick={() => props.onZoom(-1)}
            isJoined
          >
            <Icon path="M5 12h14" />
          </ControlButton>
        </div>
      </div>

      <div
        role="status"
        className="map-notice pointer-events-none absolute z-1"
      >
        {notice && (
          <div className="pointer-events-auto flex animate-reveal items-start gap-3 rounded-2xl border border-alert/40 bg-ground/95 py-2.5 ps-4 pe-2 text-sm text-pretty text-alert">
            <p className="py-1">{t(notice)}</p>
            <button
              type="button"
              onClick={props.onCloseNotice}
              aria-label="OK"
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl hover:bg-alert/10"
            >
              <Icon path="M6 6l12 12M18 6L6 18" />
            </button>
          </div>
        )}
      </div>

      {/* Required by the providers of the photos and of the relief. */}
      <div className="map-credits absolute z-1 text-xs text-muted">
        <details className="rounded-lg bg-ground/85 px-2 py-1">
          <summary className="cursor-pointer list-none">
            <bdi>{props.hasImagery ? "Powered by Esri" : "Terrain Tiles"}</bdi>
            <span aria-hidden="true"> ⓘ</span>
            <span className="sr-only">{t("sources")}</span>
          </summary>
          <p dir="ltr" className="mt-1 max-w-64 text-pretty">
            {props.hasImagery &&
              "Esri, Vantor, Earthstar Geographics, TomTom, Garmin, FAO, NOAA, USGS, © OpenStreetMap contributors, and the GIS User Community. "}
            Terrain Tiles: Mapzen, SRTM and GMTED2010 courtesy of the U.S.
            Geological Survey, ETOPO1 courtesy of NOAA. MapLibre.
          </p>
        </details>
      </div>
    </>
  );
}

type ControlButtonProps = {
  label: string;
  onClick: () => void;
  isActive?: boolean;
  isJoined?: boolean;
  children: ReactNode;
};

function ControlButton({
  label,
  onClick,
  isActive,
  isJoined,
  children,
}: ControlButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid size-11 cursor-pointer place-items-center transition duration-200 active:scale-95 ${isJoined ? "" : "rounded-2xl"} ${isActive ? "bg-lime text-ground hover:bg-lime-bright" : "bg-ground/95 text-ink hover:bg-surface"}`}
    >
      {children}
    </button>
  );
}

export function Icon({
  path,
  className = "size-5",
}: {
  path: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 fill-none stroke-current stroke-2 ${className}`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

/** The cross at the top of a panel. */
export const closeStyle =
  "-me-2 grid size-11 shrink-0 place-items-center rounded-2xl text-muted transition-colors duration-200 hover:bg-surface hover:text-ink";
