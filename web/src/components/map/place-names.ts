import type {
  GeoJSONSource,
  LayerSpecification,
  Map as MapLibreMap,
  SourceSpecification,
  StyleSpecification,
} from "maplibre-gl";

/** Names of places and roads by Esri, made to be read over the satellite photos. */
const STYLE_URL =
  "https://basemapstyles-api.arcgis.com/arcgis/rest/services/styles/v2/styles/arcgis/imagery/labels";
const PREFIX = "names-";

/** Villages and roads over the photo, while someone looks for a field. */
export class PlaceNames {
  private style: Promise<StyleSpecification> | null = null;
  private layerIds: string[] = [];
  private isWanted = false;

  constructor(
    private readonly map: MapLibreMap,
    private readonly esriKey: string,
    /** The names stay under this layer. */
    private readonly nextLayer: string,
  ) {}

  /** The map stays usable without its names: a failure is only written down. */
  async show(isWanted: boolean) {
    this.isWanted = isWanted;
    if (!isWanted) return this.remove();
    if (!this.esriKey) return;
    try {
      this.style ??= fetchStyle(this.esriKey);
      const style = await this.style;
      // The person may have left in the meantime, or come back.
      if (this.isWanted && this.layerIds.length === 0) this.add(style);
    } catch (error) {
      this.style = null;
      console.error("Place names unavailable", error);
    }
  }

  destroy() {
    this.isWanted = false;
    this.layerIds = [];
  }

  private add(style: StyleSpecification) {
    if (style.glyphs) this.map.setGlyphs(style.glyphs);
    if (typeof style.sprite === "string") this.map.setSprite(style.sprite);
    for (const [id, source] of Object.entries(style.sources)) {
      if (!this.map.getSource<GeoJSONSource>(PREFIX + id))
        this.map.addSource(PREFIX + id, source);
    }
    for (const layer of style.layers) {
      if (layer.type === "background") continue;
      const id = PREFIX + layer.id;
      this.map.addLayer(
        { ...layer, id, source: PREFIX + layer.source } as LayerSpecification,
        this.nextLayer,
      );
      this.layerIds.push(id);
    }
  }

  private remove() {
    for (const id of this.layerIds) this.map.removeLayer(id);
    this.layerIds = [];
  }
}

async function fetchStyle(esriKey: string): Promise<StyleSpecification> {
  const query = new URLSearchParams({
    language: document.documentElement.lang,
    token: esriKey,
  });
  const response = await fetch(`${STYLE_URL}?${query}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Status ${response.status}`);
  const style = (await response.json()) as StyleSpecification;
  for (const [id, source] of Object.entries(style.sources)) {
    if (source.type !== "vector" || !source.tiles) continue;
    // The address of the service describes it in the format of Esri: the tiles are enough.
    const { type, tiles, minzoom, maxzoom } = source;
    style.sources[id] = {
      type,
      tiles: tiles.map((url) => withToken(url, esriKey)),
      minzoom,
      maxzoom,
    } satisfies SourceSpecification;
  }
  if (style.glyphs) style.glyphs = withToken(style.glyphs, esriKey);
  return style;
}

/** Esri usually adds the key itself. */
function withToken(url: string, esriKey: string): string {
  if (/[?&]token=/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(esriKey)}`;
}
