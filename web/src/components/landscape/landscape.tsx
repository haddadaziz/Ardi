import { useFormatter, useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import { fields, rowsOf } from "./fields";
import { Parallax } from "./parallax";

/** Fields that light up in turn, chosen to be visible on a phone and on a desktop. */
const tour = [7, 6, 12, 11];
/** The field the camera comes down to. */
const focus = 7;

/** Where the page of the farm puts its team, see team-pins.tsx. */
export const pinsLayerId = "landscape-pins";

/** Decorative: the parcels draw themselves, then answer to the pointer. */
export function Landscape({ className = "" }: { className?: string }) {
  const t = useTranslations("Crops");
  const format = useFormatter();

  return (
    <div aria-hidden="true" className={`overflow-hidden ${className}`}>
      <Parallax>
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="camera size-full"
        >
          <RowPatterns />
          <rect width="1440" height="900" fill="#c09b76" />
          {fields.map(({ points, fill, crop, center: [x, y], hectares }, index) => {
            const turn = tour.indexOf(index);
            const style = {
              // The drawing spreads from the top left corner.
              "--delay": `${Math.round((x + y) * 0.55)}ms`,
              "--turn": turn,
            } as CSSProperties;

            return (
              <g
                key={points}
                style={style}
                className={`parcel ${turn >= 0 ? "parcel-tour" : ""} ${index === focus ? "parcel-focus" : ""}`}
              >
                <g className="parcel-ground">
                  <polygon points={points} fill={fill} stroke="#1d3a23" strokeWidth="3" />
                  <polygon points={points} fill={`url(#rows-${rowsOf[crop]})`} />
                </g>
                <polygon points={points} pathLength={1} className="parcel-trace" />
                <polygon points={points} className="parcel-light" />
                <g className="parcel-label" textAnchor="middle">
                  <text x={x} y={y} className="font-bold">
                    {t(crop)}
                  </text>
                  <text x={x} y={y} dy="1.25em" className="font-medium">
                    {t("area", {
                      area: format.number(hectares, { maximumFractionDigits: 1 }),
                    })}
                  </text>
                </g>
              </g>
            );
          })}
          <g id={pinsLayerId} />
        </svg>
      </Parallax>
      <div className="cloud cloud-1" />
      <div className="cloud cloud-2" />
    </div>
  );
}

function RowPatterns() {
  return (
    <defs>
      <pattern
        id="rows-crop"
        width="9"
        height="9"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(76)"
      >
        <path d="M0 2H9" stroke="#0f1712" strokeOpacity="0.16" strokeWidth="2" />
      </pattern>
      <pattern
        id="rows-furrow"
        width="14"
        height="14"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-11)"
      >
        <path d="M0 4H14" stroke="#4a3322" strokeOpacity="0.28" strokeWidth="2" />
      </pattern>
      <pattern
        id="rows-tree"
        width="24"
        height="24"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(-9)"
      >
        <circle cx="13.5" cy="13.5" r="6" fill="#0f1712" fillOpacity="0.35" />
        <circle cx="11.5" cy="11.5" r="5.5" fill="#1f4427" />
      </pattern>
    </defs>
  );
}
