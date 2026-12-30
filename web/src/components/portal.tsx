"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { type ReactNode, useEffect } from "react";

/** Tells the landscape which page is open: its camera moves from one to the other. */
export function Portal({ children }: { children: ReactNode }) {
  const page = useSelectedLayoutSegment() ?? "accueil";

  // On a phone, the next page starts with the landscape and not where the last one was.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);

  return (
    <main
      data-page={page}
      className="portal relative isolate flex min-h-dvh flex-col lg:flex-row lg:items-stretch lg:justify-between lg:p-[clamp(0.75rem,2.2dvh,1.25rem)]"
    >
      {children}
    </main>
  );
}
