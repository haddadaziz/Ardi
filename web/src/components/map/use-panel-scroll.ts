import { usePathname } from "next/navigation";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

/**
 * The panel stays from one page to the next, and so would its scroll. A new page starts
 * at its top. Going back, or closing an item to see its list, finds the place left
 * before. After a form, the page starts at its top: this is where the result is.
 */
export function usePanelScroll(panel: RefObject<HTMLElement | null>) {
  const path = usePathname();
  const places = useRef(new Map<string, number>());
  const previous = useRef(path);
  const isHistory = useRef(false);
  const isLink = useRef(false);

  useEffect(() => {
    const markHistory = () => {
      isHistory.current = window.location.pathname !== previous.current;
    };
    const markLink = ({ target }: MouseEvent) => {
      isLink.current =
        target instanceof Element && target.closest("a[href]") !== null;
    };
    window.addEventListener("popstate", markHistory);
    document.addEventListener("click", markLink, true);
    return () => {
      window.removeEventListener("popstate", markHistory);
      document.removeEventListener("click", markLink, true);
    };
  }, []);

  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    if (path !== previous.current) {
      const isReturn =
        isHistory.current ||
        (isLink.current && previous.current.startsWith(`${path}/`));
      const top = isReturn ? (places.current.get(path) ?? 0) : 0;
      element.scrollTo({ top, behavior: "instant" });
      previous.current = path;
    }
    isHistory.current = false;
    const remember = () => places.current.set(path, element.scrollTop);
    element.addEventListener("scroll", remember, { passive: true });
    return () => element.removeEventListener("scroll", remember);
  }, [path, panel]);
}
