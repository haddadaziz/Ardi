import {
  BufferAttribute,
  type BufferGeometry,
  Camera,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  type CustomLayerInterface,
  type Map as MapLibreMap,
  MercatorCoordinate,
} from "maplibre-gl";
import type { ActiveCrop, Position } from "@/lib/api";
import {
  boundsOfPoints,
  centerOfBounds,
  depthInside,
  hectaresOf,
  longestSideAngle,
  metresPerDegree,
  toMetres,
} from "@/lib/geometry";

/** One plant, or a piece of row for the crops sown close together. In metres. */
type Species = {
  build: (maturity: number) => BufferGeometry;
  betweenRows: number;
  alongRow: number;
  /** Radius of the shadow on the ground, none for low crops. */
  shadow?: number;
  /**
   * Low crops would disappear from the height of the camera: there are at most this
   * many pieces of row, larger than in reality on a large field.
   */
  maxPieces?: number;
  /** Days until the plant has its full size: years for a tree. */
  growsFor: number;
};

const GROWTH_SECONDS = 1.8;

export type PlantOptions = {
  corners: Position[];
  crop: ActiveCrop;
  maxPlants: number;
  isAnimated: boolean;
};

/**
 * Draws the crop of a parcel in 3D, in rows along its longest side. It is an
 * illustration: the satellite does not tell where each plant stands.
 */
export class PlantLayer implements CustomLayerInterface {
  readonly id = "plants";
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;

  private readonly origin: Position;
  private readonly places: Place[];
  private readonly species: Species;
  private readonly maturity: number;
  private readonly size: number;
  private readonly growth = { value: 0 };
  private readonly time = { value: 0 };
  private readonly wind = { value: 0 };
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly isAnimated: boolean;
  private meshes: InstancedMesh[] = [];
  private renderer?: WebGLRenderer;
  private map?: MapLibreMap;
  private grownAt: number | null = null;
  /** Heights of a few plants, to notice that the relief has changed. */
  private samples: number[] = [];
  private groundHeight = 0;

  constructor({ corners, crop, maxPlants, isAnimated }: PlantOptions) {
    this.origin = centerOfBounds(boundsOfPoints(corners));
    this.species = speciesOf(crop.code);
    this.maturity = maturityOf(crop, this.species);
    this.isAnimated = isAnimated;
    const { places, stretch } = placePlants(
      corners,
      this.origin,
      this.species,
      maxPlants,
    );
    this.places = places;
    // A large field has fewer, larger plants, so that it still looks planted.
    this.size = Math.min(stretch, 3);
  }

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext) {
    this.map = map;
    this.renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl });
    this.renderer.autoClear = false;

    // The sun of the satellite photos: in the morning, from the south-east.
    const sun = new DirectionalLight(0xfff1d6, 2.6);
    sun.position.set(0.6, -0.7, 0.9);
    this.scene.add(sun, new HemisphereLight(0xdfeeff, 0x6b5a3c, 1.7));

    const plants = new InstancedMesh(
      this.species.build(this.maturity),
      this.animate(
        new MeshLambertMaterial({ vertexColors: true, flatShading: true }),
      ),
      this.places.length,
    );
    this.addMesh(plants);
    if (this.species.shadow) {
      const shadows = new InstancedMesh(
        new CircleGeometry(this.species.shadow, 12)
          .scale(1.25, 1, 1)
          .rotateZ((3 * Math.PI) / 4)
          .translate(
            -0.5 * this.species.shadow,
            0.5 * this.species.shadow,
            0.12,
          ),
        this.animate(
          new MeshBasicMaterial({
            color: 0x0a140c,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
          }),
        ),
        this.places.length,
      );
      this.addMesh(shadows);
    }
    this.scene.matrixWorldAutoUpdate = true;
  }

  /** Puts the plants on the relief, then makes them grow the first time. */
  settle() {
    const { map } = this;
    if (!map) return;
    const [perLongitude, perLatitude] = metresPerDegree(this.origin[1]);
    const height = map.queryTerrainElevation(this.origin) ?? 0;
    const heightAt = ({ x, y }: Place) =>
      map.queryTerrainElevation([
        this.origin[0] + x / perLongitude,
        this.origin[1] + y / perLatitude,
      ]) ?? height;

    // The relief gets finer as its tiles arrive, and not everywhere at once.
    const step = Math.ceil(this.places.length / 40);
    const samples = this.places
      .filter((_, index) => index % step === 0)
      .map(heightAt);
    const isFirst = this.grownAt === null;
    const hasMoved = samples.some(
      (sample, index) => Math.abs(sample - this.samples[index]) > 0.1,
    );
    if (!isFirst && !hasMoved) return;
    this.samples = samples;
    this.groundHeight = height;

    const matrix = new Matrix4();
    const turn = new Matrix4();
    const resize = new Matrix4();
    this.places.forEach((place, index) => {
      const { x, y, angle, scale } = place;
      const ground = heightAt(place) - height;
      matrix
        .makeTranslation(x, y, ground)
        .multiply(turn.makeRotationZ(angle))
        .multiply(resize.makeScale(...repeat(scale * this.size)));
      for (const mesh of this.meshes) mesh.setMatrixAt(index, matrix);
    });
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
    if (isFirst) this.grownAt = performance.now();
    map.triggerRepaint();
  }

  /** From 0 to 1: only while the camera moves, so that a still map costs nothing. */
  setWind(strength: number) {
    this.wind.value = strength;
  }

  render(
    _: WebGL2RenderingContext,
    { defaultProjectionData }: Parameters<CustomLayerInterface["render"]>[1],
  ) {
    if (!this.renderer || !this.map || this.grownAt === null) return;
    const now = performance.now();
    const elapsed = (now - this.grownAt) / 1000;
    this.growth.value = this.isAnimated
      ? Math.min(elapsed / GROWTH_SECONDS, 1)
      : 1;
    this.time.value = elapsed;

    const { x, y, z } = MercatorCoordinate.fromLngLat(
      this.origin,
      this.groundHeight,
    );
    const metre = MercatorCoordinate.fromLngLat(
      this.origin,
    ).meterInMercatorCoordinateUnits();
    this.camera.projectionMatrix
      .fromArray(defaultProjectionData.mainMatrix as unknown as number[])
      .multiply(new Matrix4().makeTranslation(x, y, z))
      // On the map, y goes to the south.
      .multiply(new Matrix4().makeScale(metre, -metre, metre));
    this.renderer.resetState();
    this.renderer.render(this.scene, this.camera);
    this.renderer.resetState();
    if (this.growth.value < 1) this.map.triggerRepaint();
  }

  onRemove() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
      mesh.dispose();
    }
    this.meshes = [];
    this.renderer?.dispose();
    this.renderer = undefined;
    this.map = undefined;
  }

  private addMesh(mesh: InstancedMesh) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // The bounds of the instances are unknown to three.js, and the field is in view.
    mesh.frustumCulled = false;
    mesh.geometry.setAttribute(
      "delay",
      new InstancedBufferAttribute(
        new Float32Array(this.places.map(({ delay }) => delay)),
        1,
      ),
    );
    this.meshes.push(mesh);
    this.scene.add(mesh);
  }

  /** The plants come out of the ground from the middle of the field to its edges. */
  private animate<T extends MeshLambertMaterial | MeshBasicMaterial>(
    material: T,
  ): T {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.growth = this.growth;
      shader.uniforms.time = this.time;
      shader.uniforms.wind = this.wind;
      shader.vertexShader =
        `attribute float delay;\nuniform float growth;\nuniform float time;\nuniform float wind;\n${shader.vertexShader}`.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
        float age = clamp((growth - delay * 0.55) / 0.45, 0.0, 1.0) - 1.0;
        // Ends a little too large, then settles.
        transformed *= 1.0 + 2.2 * age * age * age + 1.2 * age * age;
        transformed.x += wind * sin(time * 1.7 + delay * 14.0) * transformed.z * 0.035;`,
        );
    };
    return material;
  }
}

type Place = {
  x: number;
  y: number;
  angle: number;
  scale: number;
  delay: number;
};

/** Rows along the longest side of the field, away from its edges. */
function placePlants(
  corners: Position[],
  origin: Position,
  { betweenRows, alongRow, maxPieces = Infinity }: Species,
  maxPlants: number,
): { places: Place[]; stretch: number } {
  const flat = toMetres(corners, origin);
  const angle = longestSideAngle(flat);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // The field turned so that its rows are horizontal.
  const turned = flat.map(([x, y]): Position => [
    x * cos + y * sin,
    y * cos - x * sin,
  ]);
  const [[west, south], [east, north]] = boundsOfPoints(turned);

  const squareMetres = hectaresOf(corners) * 10_000;
  const stretch = Math.max(
    1,
    Math.sqrt(
      squareMetres / (betweenRows * alongRow) / Math.min(maxPlants, maxPieces),
    ),
  );
  const [rowStep, plantStep] = [betweenRows * stretch, alongRow * stretch];
  const margin = Math.min(rowStep, plantStep) * 0.45;
  const reach = Math.hypot(east - west, north - south) / 2;
  const random = randomFrom(Math.round(squareMetres));

  const places: Place[] = [];
  for (let y = south + rowStep / 2; y < north; y += rowStep) {
    for (let x = west + plantStep / 2; x < east; x += plantStep) {
      if (depthInside([x, y], turned) < margin) continue;
      const [px, py] = [
        x + (random() - 0.5) * plantStep * 0.12,
        y + (random() - 0.5) * rowStep * 0.08,
      ];
      const [dx, dy] = [px * cos - py * sin, px * sin + py * cos];
      places.push({
        x: dx,
        y: dy,
        // Half a turn at random: a piece of row stays in its row.
        angle: angle + (random() < 0.5 ? Math.PI : 0) + (random() - 0.5) * 0.1,
        scale: 0.85 + random() * 0.3,
        delay: Math.min(1, Math.hypot(dx, dy) / reach) * 0.85 + random() * 0.15,
      });
    }
  }
  return { places, stretch };
}

/** From a sprout (0) to a full-grown plant (1), and beyond 1 for a ripe cereal. */
function maturityOf({ sowingDate }: ActiveCrop, { growsFor }: Species): number {
  const days = (Date.now() - Date.parse(sowingDate)) / 86_400_000;
  return Math.min(1.5, Math.max(0, days / growsFor));
}

/** The same field always gets the same plants. */
function randomFrom(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
}

// ------------------------------------------------------------------ Shapes

const YEAR = 365;

function speciesOf(code: string): Species {
  return species[code] ?? species.ALFALFA;
}

const cereal = (green: string, ripe: string, height: number): Species => ({
  betweenRows: 2.4,
  alongRow: 2.4,
  maxPieces: 1_600,
  growsFor: 110,
  build: (maturity) => {
    // Green until it is full-grown, then ripe.
    const color = mix(green, ripe, (maturity - 1.05) / 0.25);
    const tall = height * sizeFrom(maturity, 0.2);
    const random = randomFrom(7);
    return merge(
      Array.from({ length: 26 }, () =>
        paint(
          new ConeGeometry(0.16, tall * (0.8 + random() * 0.4), 3, 1, true)
            .rotateX(Math.PI / 2)
            .translate(0, 0, tall / 2)
            .rotateX((random() - 0.5) * 0.35)
            .rotateY((random() - 0.5) * 0.35)
            .translate((random() - 0.5) * 2.4, (random() - 0.5) * 2.4, 0),
          mix(color, "#ffffff", random() * 0.14),
        ),
      ),
    );
  },
});

type RowOptions = {
  leaf: string;
  height: number;
  width: number;
  fruit?: string;
  days?: number;
};

/** Four metres of a row of vegetables. */
const row = ({
  leaf,
  height,
  width,
  fruit,
  days = 80,
}: RowOptions): Species => ({
  betweenRows: 2,
  alongRow: 4,
  maxPieces: 1_400,
  growsFor: days,
  build: (maturity) => {
    const grown = sizeFrom(maturity, 0.22);
    const random = randomFrom(11);
    const parts: BufferGeometry[] = [];
    for (let index = 0; index < 5; index++) {
      const x = -1.6 + index * 0.8;
      const tall = height * grown * (0.85 + random() * 0.3);
      parts.push(
        paint(
          new IcosahedronGeometry(0.5, 0)
            .rotateZ(random() * 6)
            .scale(width * grown, width * grown, tall)
            .translate(x, (random() - 0.5) * 0.15, tall / 2),
          mix(leaf, "#ffffff", random() * 0.12),
        ),
      );
      if (fruit && maturity > 0.7) {
        for (const side of [-1, 1]) {
          parts.push(
            paint(
              new IcosahedronGeometry(0.11, 0).translate(
                x + (random() - 0.5) * 0.4,
                side * width * 0.42,
                tall * (0.3 + random() * 0.35),
              ),
              fruit,
            ),
          );
        }
      }
    }
    return merge(parts);
  },
});

type TreeOptions = {
  leaf: string;
  height: number;
  spread: number;
  fruit?: string;
  betweenRows: number;
  alongRow: number;
};

const tree = (options: TreeOptions): Species => ({
  betweenRows: options.betweenRows,
  alongRow: options.alongRow,
  shadow: options.spread * 0.55,
  growsFor: 7 * YEAR,
  build: (maturity) => {
    const { leaf, height, spread, fruit } = options;
    const random = randomFrom(23);
    const trunk = height * 0.36;
    const parts = [
      paint(
        new CylinderGeometry(spread * 0.045, spread * 0.08, trunk, 5, 1, true)
          .rotateX(Math.PI / 2)
          .translate(0, 0, trunk / 2),
        "#6b553f",
      ),
    ];
    const crowns: [x: number, y: number, z: number, size: number][] = [
      [0, 0, 0.72, 0.62],
      [0.24, 0.08, 0.56, 0.46],
      [-0.22, 0.14, 0.58, 0.46],
      [0.02, -0.25, 0.55, 0.44],
    ];
    for (const [x, y, z, size] of crowns) {
      parts.push(
        paint(
          new IcosahedronGeometry(0.5, 1)
            .rotateZ(random() * 6)
            .scale(size * spread, size * spread, size * height * 0.72)
            .translate(x * spread, y * spread, z * height),
          mix(leaf, "#ffffff", random() * 0.14),
        ),
      );
    }
    if (fruit && maturity > 0.4) {
      for (let index = 0; index < 14; index++) {
        const angle = index * 2.4;
        const z = 0.42 + (index / 14) * 0.38;
        const reach =
          spread * 0.47 * Math.sin(Math.PI * Math.min(0.95, 1.25 - z));
        parts.push(
          paint(
            new IcosahedronGeometry(0.13, 0).translate(
              Math.cos(angle) * reach,
              Math.sin(angle) * reach,
              z * height,
            ),
            fruit,
          ),
        );
      }
    }
    const grown = sizeFrom(maturity, 0.35);
    return merge(parts).scale(grown, grown, grown);
  },
});

const palm: Species = {
  betweenRows: 9,
  alongRow: 9,
  shadow: 2.4,
  growsFor: 12 * YEAR,
  build: (maturity) => {
    const height = 7.5;
    const parts = [
      paint(
        new CylinderGeometry(0.22, 0.34, height, 6, 1, true)
          .rotateX(Math.PI / 2)
          .translate(0, 0, height / 2),
        "#7a6248",
      ),
    ];
    for (let index = 0; index < 16; index++) {
      const isUpper = index % 2 === 0;
      const frond = new PlaneGeometry(3.4, 0.62, 5, 2);
      const points = frond.getAttribute("position") as BufferAttribute;
      for (let point = 0; point < points.count; point++) {
        const along = (points.getX(point) + 1.7) / 3.4;
        const across = points.getY(point);
        // Narrow at both ends, folded along its middle, and falling at the tip.
        points.setXYZ(
          point,
          along * 3.3,
          across * Math.sin(Math.PI * Math.min(0.95, along * 0.8 + 0.15)),
          (isUpper ? 1.5 : 0.7) * along -
            (isUpper ? 2.3 : 2.6) * along * along -
            Math.abs(across) * 0.5,
        );
      }
      // Both faces: a frond is seen from above and from below.
      const below = frond.clone();
      below.setIndex(Array.from(frond.getIndex()!.array).reverse());
      for (const face of [frond, below]) {
        parts.push(
          paint(
            face.rotateZ((index / 16) * Math.PI * 2).translate(0, 0, height),
            isUpper ? "#6f9650" : "#587f43",
          ),
        );
      }
    }
    const grown = sizeFrom(maturity, 0.35);
    return merge(parts).scale(grown, grown, grown);
  },
};

const vine: Species = {
  betweenRows: 2.8,
  alongRow: 4,
  maxPieces: 1_400,
  growsFor: 3 * YEAR,
  build: (maturity) => {
    const grown = sizeFrom(maturity, 0.4);
    const random = randomFrom(31);
    const parts = [
      paint(
        new CylinderGeometry(0.05, 0.05, 1.7, 4, 1, true)
          .rotateX(Math.PI / 2)
          .translate(-2, 0, 0.85),
        "#8d7b62",
      ),
    ];
    for (let index = 0; index < 4; index++) {
      parts.push(
        paint(
          new IcosahedronGeometry(0.5, 0)
            .scale(1.25, 0.65 * grown, 1.05 * grown)
            .translate(
              -1.5 + index,
              (random() - 0.5) * 0.1,
              0.6 + 0.45 * grown,
            ),
          mix("#5f8a3c", "#ffffff", random() * 0.14),
        ),
      );
    }
    return merge(parts);
  },
};

const species: Record<string, Species> = {
  SOFT_WHEAT: cereal("#6fa544", "#dcb75c", 0.95),
  DURUM_WHEAT: cereal("#7aa84a", "#d9a94a", 0.9),
  BARLEY: cereal("#83b054", "#e3c878", 0.8),
  CORN: cereal("#4f8f3a", "#b9a254", 2.1),
  ALFALFA: row({ leaf: "#5c9a45", height: 0.55, width: 1.5, days: 60 }),
  FABA_BEAN: row({ leaf: "#5b9450", height: 0.9, width: 0.95 }),
  CHICKPEA: row({ leaf: "#86a865", height: 0.5, width: 0.85 }),
  LENTIL: row({ leaf: "#8bab5e", height: 0.4, width: 0.85 }),
  TOMATO: row({ leaf: "#4c8a3c", height: 1.35, width: 0.9, fruit: "#e2452f" }),
  PEPPER: row({ leaf: "#3f8038", height: 0.85, width: 0.8, fruit: "#e8a21e" }),
  POTATO: row({ leaf: "#5a9348", height: 0.6, width: 1.05 }),
  ONION: row({ leaf: "#7faa6a", height: 0.5, width: 0.45 }),
  MELON: row({ leaf: "#5d9549", height: 0.35, width: 1.5, fruit: "#e5c06a" }),
  SUGAR_BEET: row({ leaf: "#4d9140", height: 0.55, width: 0.95 }),
  STRAWBERRY: row({
    leaf: "#4a8d3f",
    height: 0.35,
    width: 0.75,
    fruit: "#e03a3e",
  }),
  OLIVE: tree({
    leaf: "#7d9270",
    height: 4.6,
    spread: 4.6,
    betweenRows: 8,
    alongRow: 6.5,
  }),
  CITRUS: tree({
    leaf: "#2f6f35",
    height: 3.4,
    spread: 3.8,
    fruit: "#ff9a2e",
    betweenRows: 6,
    alongRow: 5,
  }),
  ALMOND: tree({
    leaf: "#86a95f",
    height: 4.8,
    spread: 4.4,
    betweenRows: 7,
    alongRow: 6,
  }),
  GRAPEVINE: vine,
  DATE_PALM: palm,
};

/** A young plant is small, and never invisible. */
const sizeFrom = (maturity: number, smallest: number) =>
  smallest + (1 - smallest) * Math.min(1, maturity);

function mix(from: string, to: string, amount: number): string {
  const color = new Color(from).lerp(
    new Color(to),
    Math.min(1, Math.max(0, amount)),
  );
  return `#${color.getHexString()}`;
}

/** Every part has its own color, so that a plant is drawn at once. */
function paint(geometry: BufferGeometry, color: string): BufferGeometry {
  const part = geometry.index ? geometry.toNonIndexed() : geometry;
  const { r, g, b } = new Color(color);
  const { count } = part.getAttribute("position");
  part.setAttribute(
    "color",
    new BufferAttribute(
      new Float32Array(Array.from({ length: count }, () => [r, g, b]).flat()),
      3,
    ),
  );
  part.deleteAttribute("uv");
  part.computeVertexNormals();
  return part;
}

const merge = (parts: BufferGeometry[]) => mergeGeometries(parts);

const repeat = (value: number): [number, number, number] => [
  value,
  value,
  value,
];
