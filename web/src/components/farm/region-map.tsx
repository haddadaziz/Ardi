"use client";

import type { CSSProperties } from "react";
import { lowerLeaf, stem, upperLeaf } from "@/components/logo";
import type { Region } from "@/lib/api";
import { centerOf, mapSize, regions } from "./regions";

type RegionMapProps = {
  region: Region | null;
  onSelect?: (region: Region) => void;
  /** The region under the mouse, before the choice. */
  onPoint?: (region: Region | null) => void;
};

/** Greens of the fields, so that neighbours differ slightly. */
const fills = ["#2f6335", "#3b6a37", "#2c5631", "#478540"];

/**
 * Morocco in place of the fields, with a sprout planted in the region of the farm.
 * It doubles the list of the form for the mouse, so a screen reader ignores it.
 */
export function RegionMap({ region, onSelect, onPoint }: RegionMapProps) {
  const [x, y] = region ? centerOf(region) : [];
  const focus = { "--x": x, "--y": y } as CSSProperties;

  return (
    <div aria-hidden="true" className="region-map">
      <svg
        viewBox={`0 0 ${mapSize.width} ${mapSize.height}`}
        className="size-full overflow-visible"
      >
        <g
          className="region-camera"
          style={focus}
          data-focused={region !== null}
        >
          {regions.map(({ code, points }, index) => (
            <g
              key={code}
              data-selected={code === region}
              onClick={onSelect && (() => onSelect(code))}
              onPointerEnter={() => onPoint?.(code)}
              onPointerLeave={() => onPoint?.(null)}
              style={{ "--order": index } as CSSProperties}
              className={`region ${onSelect ? "region-choice" : ""}`}
            >
              <polygon
                points={points}
                fill={fills[index % fills.length]}
                className="region-ground"
              />
              {/* The rows of the landscape, see landscape.tsx. */}
              <polygon
                points={points}
                fill="url(#rows-crop)"
                className="pointer-events-none"
              />
            </g>
          ))}
          {region && (
            <g
              key={region}
              transform={`translate(${x} ${y})`}
              className="pointer-events-none"
            >
              <ellipse rx="15" ry="5" className="fill-ground/50" />
              <g transform="translate(-24 -45) scale(0.75)">
                <path d={stem} className="sprout-stem fill-ground" />
                <path
                  d={lowerLeaf}
                  className="sprout-leaf origin-[23px_42px] fill-ground"
                />
                <path
                  d={upperLeaf}
                  className="sprout-leaf origin-[33px_17px] fill-ground"
                />
              </g>
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
