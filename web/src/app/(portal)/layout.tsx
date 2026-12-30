import { Landscape } from "@/components/landscape/landscape";
import { Portal } from "@/components/portal";

/** The landscape stays from one page to the next: only its camera moves. */
export default function PortalLayout({ children }: LayoutProps<"/">) {
  return (
    <Portal>
      <Landscape className="landscape absolute inset-0 -z-10 max-lg:bottom-auto max-lg:h-[max(24rem,60dvh)]" />
      <div className="portal-shade pointer-events-none absolute inset-0 -z-10 bg-linear-to-t from-ground/90 via-ground/10 to-transparent max-lg:hidden" />
      {children}
    </Portal>
  );
}
