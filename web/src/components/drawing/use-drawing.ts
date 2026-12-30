"use client";

import { useEffect, useEffectEvent } from "react";
import type { Draft } from "@/components/map/draft";
import { useFarmMap } from "@/components/map/map-context";
import type { Polygon } from "@/lib/api";
import { cornersOf } from "@/lib/geometry";

type Drawing = {
  target: Draft["target"];
  /** The outline to correct. */
  polygon?: Polygon | null;
  onCancel: () => void;
};

/** Opens the pencil of the map while the page is there, with its keyboard shortcuts. */
export function useDrawing({ target, polygon, onCancel }: Drawing) {
  const { draft, changeDraft, stopLocating } = useFarmMap();

  const start = useEffectEvent(() =>
    changeDraft({
      type: "start",
      target,
      corners: polygon ? cornersOf(polygon) : undefined,
    }),
  );
  useEffect(() => {
    start();
    return () => {
      changeDraft({ type: "stop" });
      stopLocating();
    };
  }, [changeDraft, stopLocating]);

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (!draft || isTyping(event.target)) return;
    const { corners, isClosed, activeCorner } = draft;
    if (event.key === "Escape") {
      if (activeCorner !== null) changeDraft({ type: "choose", index: null });
      else onCancel();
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

  return draft;
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLSelectElement;
