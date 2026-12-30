import {
  type GeoJSONSource,
  type LayerSpecification,
  type Map as MapLibreMap,
  type MapMouseEvent,
  Marker,
  type SourceSpecification,
} from "maplibre-gl";
import type { Position } from "@/lib/api";
import { type Draft, type DraftAction, MIN_CORNERS } from "./draft";

export type OutlineLabels = {
  map: string;
  corner: (number: number) => string;
  middle: (number: number) => string;
  here: string;
  found: string;
};

/** Draws the outline on the map, and turns touches into changes of the draft. */
export class OutlineEditor {
  static readonly sources: Record<string, SourceSpecification> = {
    draft: {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    },
    "draft-next": {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    },
  };

  static layers(colors: { line: string; alert: string }): LayerSpecification[] {
    const color = [
      "case",
      ["get", "hasProblem"],
      colors.alert,
      colors.line,
    ] as never;
    return [
      {
        id: "draft-fill",
        type: "fill",
        source: "draft",
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": color, "fill-opacity": 0.22 },
      },
      {
        id: "draft-next",
        type: "line",
        source: "draft-next",
        paint: {
          "line-color": colors.line,
          "line-width": 2,
          "line-dasharray": [2, 2],
        },
      },
      {
        id: "draft-line",
        type: "line",
        source: "draft",
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": color, "line-width": 3.5 },
      },
    ];
  }

  private draft: Draft | null = null;
  private corners: Marker[] = [];
  private middles: Marker[] = [];
  private isDragging = false;

  constructor(
    private readonly map: MapLibreMap,
    private readonly labels: OutlineLabels,
    private readonly onDraft: (action: DraftAction) => void,
  ) {
    map.on("click", this.handleClick);
    map.on("mousemove", this.handleMove);
  }

  destroy() {
    this.map.off("click", this.handleClick);
    this.map.off("mousemove", this.handleMove);
    this.clear();
  }

  show(draft: Draft | null, hasProblem: boolean) {
    const wasOpen = this.draft && !this.draft.isClosed;
    this.draft = draft;
    const isOpen = draft !== null && !draft.isClosed;
    if (isOpen !== Boolean(wasOpen)) {
      // Two quick corners are not a zoom.
      this.map.doubleClickZoom[isOpen ? "disable" : "enable"]();
      this.map.getCanvas().style.cursor = isOpen ? "crosshair" : "";
    }
    this.drawLines(draft, hasProblem);
    if (!isOpen || draft.corners.length === 0) this.drawNext(null);
    if (draft) this.placeMarkers(draft);
    else this.clear();
  }

  private drawLines(draft: Draft | null, hasProblem: boolean) {
    const features: GeoJSON.Feature[] = [];
    const properties = { hasProblem };
    if (draft && draft.corners.length > 1) {
      const { corners, isClosed } = draft;
      const ring = [...corners, corners[0]];
      features.push({
        type: "Feature",
        properties,
        geometry: {
          type: "LineString",
          coordinates: isClosed ? ring : corners,
        },
      });
      if (corners.length >= MIN_CORNERS) {
        features.push({
          type: "Feature",
          properties,
          geometry: { type: "Polygon", coordinates: [ring] },
        });
      }
    }
    this.setData("draft", features);
  }

  /** The side that the next corner would add, under the pointer of a mouse. */
  private drawNext(pointer: Position | null) {
    const corners = this.draft?.corners ?? [];
    const last = corners.at(-1);
    this.setData(
      "draft-next",
      pointer && last
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: {
                type: "LineString",
                coordinates:
                  corners.length > 1
                    ? [last, pointer, corners[0]]
                    : [last, pointer],
              },
            },
          ]
        : [],
    );
  }

  private placeMarkers({ corners, isClosed, activeCorner }: Draft) {
    while (this.corners.length > corners.length) this.corners.pop()!.remove();
    corners.forEach((position, index) => {
      this.corners[index] ??= this.createCorner(index);
      const marker = this.corners[index].setLngLat(position);
      const element = marker.getElement();
      element.dataset.active = String(index === activeCorner);
      element.dataset.closes = String(
        !isClosed && index === 0 && corners.length >= MIN_CORNERS,
      );
    });

    // A finger holds one of them: they come back when it leaves.
    const count = isClosed && !this.isDragging ? corners.length : 0;
    while (this.middles.length > count) this.middles.pop()!.remove();
    for (let index = 0; index < count; index++) {
      const [a, b] = [corners[index], corners[(index + 1) % count]];
      this.middles[index] ??= this.createMiddle(index);
      this.middles[index].setLngLat([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    }
  }

  private createCorner(index: number): Marker {
    const element = createHandle(
      "corner-handle",
      this.labels.corner(index + 1),
    );
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!this.draft) return;
      if (!this.draft.isClosed) {
        if (index === 0) this.onDraft({ type: "close" });
        return;
      }
      const isActive = this.draft.activeCorner === index;
      this.onDraft({ type: "choose", index: isActive ? null : index });
    });
    const marker = this.addMarker(element);
    marker.on("dragstart", () => {
      this.isDragging = true;
    });
    marker.on("drag", () => {
      this.onDraft({ type: "move", index, position: positionOf(marker) });
    });
    marker.on("dragend", () => {
      this.isDragging = false;
      this.onDraft({ type: "move", index, position: positionOf(marker) });
    });
    return marker;
  }

  private createMiddle(index: number): Marker {
    const element = createHandle(
      "middle-handle",
      this.labels.middle(index + 1),
    );
    const marker = this.addMarker(element);
    const insert = () =>
      this.onDraft({
        type: "insert",
        index: index + 1,
        position: positionOf(marker),
      });
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      insert();
    });
    marker.on("dragend", insert);
    return marker;
  }

  private addMarker(element: HTMLElement): Marker {
    const label = element.getAttribute("aria-label")!;
    const marker = new Marker({ element, draggable: true, anchor: "center" })
      .setLngLat([0, 0])
      .addTo(this.map);
    element.removeAttribute("role");
    element.setAttribute("aria-label", label);
    return marker;
  }

  private readonly handleClick = ({ lngLat }: MapMouseEvent) => {
    if (!this.draft || this.draft.isClosed) return;
    this.onDraft({ type: "add", position: [lngLat.lng, lngLat.lat] });
  };

  private readonly handleMove = ({ lngLat }: MapMouseEvent) => {
    if (!this.draft || this.draft.isClosed) return;
    if (matchMedia("(hover: hover)").matches)
      this.drawNext([lngLat.lng, lngLat.lat]);
  };

  private setData(id: "draft" | "draft-next", features: GeoJSON.Feature[]) {
    (this.map.getSource(id) as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features,
    });
  }

  private clear() {
    for (const marker of [...this.corners, ...this.middles]) marker.remove();
    this.corners = [];
    this.middles = [];
    this.isDragging = false;
  }
}

function createHandle(className: string, label: string): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.className = className;
  element.setAttribute("aria-label", label);
  return element;
}

function positionOf(marker: Marker): Position {
  const { lng, lat } = marker.getLngLat();
  return [lng, lat];
}
