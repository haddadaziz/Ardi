"use client";

import { useSyncExternalStore } from "react";

const KEY = "ardi-map-3d";
const CHANGED = "ardi-map-3d-changed";

type DeviceHints = {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

/**
 * 3D by default, except on a small device or once it was too slow. The choice of the
 * person always wins.
 */
export function useViewMode() {
  const choice = useSyncExternalStore(subscribe, readChoice, () => null);
  const isCapable = useSyncExternalStore(
    subscribeToNothing,
    canShow3D,
    () => false,
  );
  return {
    is3D: choice === null ? isCapable : choice === "on",
    isChosen: choice === "on",
    set3D: (is3D: boolean) => store(is3D ? "on" : "off"),
    /** Remembered, so that the next visit does not start with a slow flight. */
    giveUp3D: () => store("slow"),
  };
}

function canShow3D(): boolean {
  const { deviceMemory = 8, connection } = navigator as Navigator & DeviceHints;
  return (
    deviceMemory > 2 &&
    navigator.hardwareConcurrency > 2 &&
    !connection?.saveData
  );
}

function readChoice(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function store(choice: string) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    // Private browsing: the choice lasts until nothing keeps it.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const subscribeToNothing = () => () => {};
