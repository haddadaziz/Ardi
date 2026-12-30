"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { fields } from "@/components/landscape/fields";
import { pinsLayerId } from "@/components/landscape/landscape";
import { initials } from "@/components/ui/avatar";

type Person = { id: string; name: string; isPending?: boolean };

/** Fields that the menu, the panel and the caption leave visible, the best placed first. */
const places = [7, 6, 12, 11, 5];

type TeamPinsProps = {
  people: Person[];
  activeId: string | null;
  onPoint: (id: string | null) => void;
};

/** Decorative: gives everyone a field. The list next to it holds the same people. */
export function TeamPins({ people, activeId, onPoint }: TeamPinsProps) {
  // The landscape belongs to the layout, so that it stays from one page to the next.
  const layer = useSyncExternalStore(
    subscribeToNothing,
    () => document.getElementById(pinsLayerId),
    () => null,
  );
  if (!layer) return null;

  return createPortal(
    people.slice(0, places.length).map(({ id, name, isPending }, index) => {
      const { points, center } = fields[places[index]];
      return (
        <g
          key={id}
          className="pin"
          data-active={id === activeId}
          data-pending={isPending}
          onPointerEnter={() => onPoint(id)}
          onPointerLeave={() => onPoint(null)}
        >
          <polygon points={points} className="pin-field" />
          <g transform={`translate(${center.join(" ")})`} textAnchor="middle">
            <g
              className="pin-mark"
              style={{ animationDelay: `${0.5 + index * 0.12}s` }}
            >
              <path d="M0 30 L-12 14 H12 Z" className="pin-tip" />
              <circle r="24" className="pin-disc" />
              <text dy="0.35em" className="pin-initials">
                {initials(name)}
              </text>
            </g>
            <text y="56" className="pin-name">
              {isPending ? name.split("@")[0] : name.split(" ")[0]}
            </text>
          </g>
        </g>
      );
    }),
    layer,
  );
}

const subscribeToNothing = () => () => {};
