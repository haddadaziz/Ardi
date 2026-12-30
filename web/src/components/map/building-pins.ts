import { type Map as MapLibreMap, Marker } from "maplibre-gl";
import { BARN } from "@/components/livestock/barn";
import type { Position } from "@/lib/api";

export type BuildingPin = {
  id: string;
  name: string;
  at: Position;
  count: string;
  detail: string;
  /** More animals than places. */
  isFull: boolean;
};

const SVG = "http://www.w3.org/2000/svg";

/** A barn with its number of animals on the map. Its name appears under the pointer. */
export class BuildingPins {
  private markers: Marker[] = [];
  places: Position[] = [];
  private sizes: { width: number; height: number }[] = [];

  constructor(
    private readonly map: MapLibreMap,
    private readonly onSelect: (id: string) => void,
  ) {}

  show(pins: BuildingPin[], selectedId: string | null) {
    this.destroy();
    this.places = pins.map(({ at }) => at);
    this.markers = pins.map((pin) => {
      const element = this.createElement(pin);
      element.dataset.selected = String(pin.id === selectedId);
      const marker = new Marker({
        element,
        anchor: "center",
        opacityWhenCovered: "1",
      })
        .setLngLat(pin.at)
        .addTo(this.map);
      // The marker gives itself the role of a picture.
      element.removeAttribute("role");
      element.setAttribute("aria-label", `${pin.name}, ${pin.detail}`);
      return marker;
    });
    this.sizes = this.markers.map((marker) => {
      const { offsetWidth, offsetHeight } = marker.getElement();
      return { width: offsetWidth, height: offsetHeight };
    });
  }

  /** What they cover on the screen, in pixels. */
  boxes() {
    return this.places.map((at, index) => ({
      ...this.map.project(at),
      ...this.sizes[index],
    }));
  }

  destroy() {
    for (const marker of this.markers) marker.remove();
    this.markers = [];
  }

  private createElement({ id, name, count, isFull }: BuildingPin) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = "building-pin";
    element.dataset.full = String(isFull);
    const box = document.createElement("span");
    box.className = "building-pin-box";
    const icon = document.createElementNS(SVG, "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", BARN);
    icon.append(path);
    const total = document.createElement("strong");
    total.textContent = count;
    const title = document.createElement("span");
    title.className = "building-pin-name";
    title.dir = "auto";
    title.textContent = name;
    box.append(icon, total, title);
    element.append(box);
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      this.onSelect(id);
    });
    return element;
  }
}
