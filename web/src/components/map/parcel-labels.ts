import { type Map as MapLibreMap, Marker } from "maplibre-gl";
import type { Parcel } from "@/lib/api";
import { cornersOf, labelPointOf } from "@/lib/geometry";
import type { ParcelLabel } from "./map-scene";

type Label = {
  marker: Marker;
  hectares: number;
  /** Size of the open label, which does not change once its text is written. */
  width: number;
  height: number;
};

/** Its center and its size on the screen. */
type Box = { x: number; y: number; width: number; height: number };

/** Free space kept between two labels, in pixels. */
const GAP = 6;

/** Name of each parcel on the map, as a button that the keyboard reaches too. */
export class ParcelLabels {
  private labels = new Map<string, Label>();
  private frame = 0;

  constructor(
    private readonly map: MapLibreMap,
    private readonly onSelect: (id: string) => void,
    private readonly onPoint: (id: string | null) => void,
    /** The buildings, which the names must leave visible. */
    private readonly pins: () => Box[],
  ) {
    map.on("move", this.requestFit);
  }

  show(parcels: Parcel[], labels: Map<string, ParcelLabel>) {
    this.clear();
    for (const { id, polygon, areaHectares } of parcels) {
      const { name, detail } = labels.get(id)!;
      const element = document.createElement("button");
      element.type = "button";
      element.className = "parcel-tag";
      const box = document.createElement("span");
      box.className = "parcel-tag-box";
      box.dir = "auto";
      const title = document.createElement("strong");
      title.textContent = name;
      const subtitle = document.createElement("span");
      subtitle.textContent = detail;
      box.append(title, subtitle);
      element.append(box);
      element.addEventListener("click", (event) => {
        event.stopPropagation();
        this.onSelect(id);
      });
      element.addEventListener("pointerenter", () => this.onPoint(id));
      element.addEventListener("pointerleave", () => this.onPoint(null));

      const marker = new Marker({
        element,
        anchor: "center",
        opacityWhenCovered: "1",
      })
        .setLngLat(labelPointOf(cornersOf(polygon)))
        .addTo(this.map);
      // The marker gives itself the role of a picture.
      element.removeAttribute("role");
      element.setAttribute("aria-label", `${name}, ${detail}`);
      this.labels.set(id, {
        marker,
        hectares: areaHectares,
        width: box.offsetWidth,
        height: box.offsetHeight,
      });
    }
    this.requestFit();
  }

  mark(selectedId: string | null, pointedId: string | null) {
    for (const [id, { marker }] of this.labels) {
      const element = marker.getElement();
      element.dataset.selected = String(id === selectedId);
      element.dataset.pointed = String(id === pointedId);
      element.dataset.aside = String(selectedId !== null && id !== selectedId);
    }
  }

  /** While drawing, a touch on a label must reach the map. */
  setMuted(isMuted: boolean) {
    this.map.getContainer().classList.toggle("is-drawing", isMuted);
  }

  destroy() {
    this.map.off("move", this.requestFit);
    cancelAnimationFrame(this.frame);
    this.clear();
  }

  readonly requestFit = () => {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      this.fit();
    });
  };

  /** Where labels would cover each other, the smaller parcels become a dot. */
  private fit() {
    const pins = this.pins();
    const placed: Box[] = [...pins];
    const largestFirst = [...this.labels.values()].sort(
      (a, b) => b.hectares - a.hectares,
    );
    for (const { marker, width, height } of largestFirst) {
      const { x, y: middle } = this.map.project(marker.getLngLat());
      const touches = (y: number) => (other: Box) =>
        Math.abs(other.x - x) < (other.width + width) / 2 + GAP &&
        Math.abs(other.y - y) < (other.height + height) / 2 + GAP;
      // A building next to the name moves it down, if it stays on its parcel.
      const pin = pins.find(touches(middle));
      const below = pin ? pin.y + (pin.height + height) / 2 + GAP + 1 : middle;
      const y = below - middle <= height ? below : middle;
      const isCovered = placed.some(touches(y));
      marker.setOffset([0, isCovered ? 0 : y - middle]);
      marker.getElement().dataset.dot = String(isCovered);
      if (!isCovered) placed.push({ x, y, width, height });
    }
  }

  private clear() {
    for (const { marker } of this.labels.values()) marker.remove();
    this.labels.clear();
  }
}
