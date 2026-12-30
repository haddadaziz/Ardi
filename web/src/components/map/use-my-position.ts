"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Position } from "@/lib/api";

export type MyPosition = { at: Position; /** In metres. */ accuracy: number };

/** Follows the person on the ground, from the moment they ask for it. */
export function useMyPosition() {
  const [here, setHere] = useState<MyPosition | null>(null);
  const watch = useRef<number | null>(null);

  const stop = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setHere(null);
  }, []);
  useEffect(() => stop, [stop]);

  /** Resolves with the first position, or null when it cannot be read. */
  const start = useCallback((): Promise<MyPosition | null> => {
    if (!navigator.geolocation) return Promise.resolve(null);
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    return new Promise((resolve) => {
      watch.current = navigator.geolocation.watchPosition(
        ({ coords }) => {
          const position: MyPosition = {
            at: [coords.longitude, coords.latitude],
            accuracy: coords.accuracy,
          };
          setHere(position);
          resolve(position);
        },
        // Later on, a lost signal only leaves the last position in place.
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 20_000, maximumAge: 5_000 },
      );
    });
  }, []);

  return { here, startLocating: start, stopLocating: stop };
}
