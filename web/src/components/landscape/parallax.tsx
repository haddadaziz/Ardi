"use client";

import { type ReactNode, useEffect, useRef } from "react";

const AMPLITUDE = 14;

/** Moves its content slightly against the mouse, like a view from a drone. */
export function Parallax({ children }: { children: ReactNode }) {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canMove = window.matchMedia(
      "(hover: hover) and (prefers-reduced-motion: no-preference)",
    );
    function follow({ clientX, clientY }: PointerEvent) {
      if (!layer.current || !canMove.matches) return;
      const x = (0.5 - clientX / window.innerWidth) * 2 * AMPLITUDE;
      const y = (0.5 - clientY / window.innerHeight) * 2 * AMPLITUDE;
      layer.current.style.translate = `${x}px ${y}px`;
    }
    window.addEventListener("pointermove", follow, { passive: true });
    return () => window.removeEventListener("pointermove", follow);
  }, []);

  return (
    <div
      ref={layer}
      // Larger than its frame, so that the movement never shows an edge.
      className="absolute -inset-4 transition-[translate] duration-700 ease-out"
    >
      {children}
    </div>
  );
}
