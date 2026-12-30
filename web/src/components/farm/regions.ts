import type { Region } from "@/lib/api";

type Point = [longitude: number, latitude: number];

/**
 * Simplified original drawing of the 12 regions, in the angular style of the fields.
 * It locates a farm and is not meant for measuring. Neighbours share their corners.
 */
const corners: Record<string, Point> = {
  // Mediterranean and Atlantic coast, from Saïdia to the south
  saidia: [-2.2, 35.1],
  nador: [-2.95, 35.4],
  alHoceima: [-3.75, 35.25],
  jebha: [-4.7, 35.25],
  ceuta: [-5.3, 35.9],
  tangier: [-5.95, 35.8],
  larache: [-6.25, 34.95],
  rabat: [-6.95, 33.95],
  casablanca: [-7.65, 33.6],
  elJadida: [-8.55, 33.25],
  oualidia: [-9, 32.75],
  safi: [-9.3, 32.3],
  essaouira: [-9.8, 31.5],
  imsouane: [-9.85, 30.9],
  agadir: [-9.65, 30.35],
  mirleft: [-10.05, 29.55],
  tanTan: [-11.3, 28.45],
  akhfennir: [-11.95, 28.1],
  tarfaya: [-12.95, 27.95],
  laayoune: [-13.45, 27.1],
  boujdour: [-14.5, 26.1],
  cape: [-14.95, 24.7],
  dakhla: [-15.95, 23.75],
  lagouira: [-17.05, 20.95],
  // Inland borders, from the south to the north-east
  south: [-13.1, 21.35],
  south2: [-13.1, 22.6],
  south3: [-12, 23.4],
  south4: [-12, 24.6],
  smara: [-12, 26],
  smara2: [-8.67, 26],
  east1: [-8.67, 27.3],
  east2: [-8.67, 28.75],
  tata: [-7.4, 29.35],
  zagora: [-6.1, 29.65],
  tafilalet: [-4.7, 30.3],
  tafilalet2: [-3.6, 30.95],
  figuig: [-3.1, 31.9],
  figuig2: [-1.2, 32.1],
  figuig3: [-1.65, 33.1],
  oujda: [-1.75, 34.6],
  // Meeting points of the regions
  sebou: [-5.55, 34.6],
  rif: [-3.85, 34.8],
  taza: [-3.55, 34.1],
  missour: [-3.2, 33.1],
  midelt: [-4.05, 32.6],
  khenifra: [-5, 32.75],
  oulmes: [-5.75, 33.2],
  zaer: [-6.6, 33.2],
  settat: [-6.95, 32.35],
  youssoufia: [-8.2, 32.45],
  demnate: [-6.65, 31.6],
  imilchil: [-5.65, 32.15],
  toubkal: [-7.4, 31.2],
  tizi: [-8.8, 30.85],
  taliouine: [-7.05, 30.5],
  foumZguid: [-6.3, 30.45],
  guelmim: [-9.2, 29.4],
  assa: [-9.7, 27.75],
  galtat: [-13.4, 24.75],
};

const outlines: Record<Region, string> = {
  TANGER_TETOUAN_AL_HOCEIMA: "alHoceima jebha ceuta tangier larache sebou rif",
  ORIENTAL:
    "saidia nador alHoceima rif taza missour midelt figuig figuig2 figuig3 oujda",
  FES_MEKNES: "rif sebou oulmes khenifra midelt missour taza",
  RABAT_SALE_KENITRA: "larache rabat zaer oulmes sebou",
  BENI_MELLAL_KHENIFRA: "oulmes zaer settat demnate imilchil khenifra",
  CASABLANCA_SETTAT:
    "rabat casablanca elJadida oualidia youssoufia settat zaer",
  MARRAKECH_SAFI:
    "oualidia safi essaouira imsouane tizi toubkal demnate settat youssoufia",
  DRAA_TAFILALET:
    "midelt khenifra imilchil demnate toubkal taliouine foumZguid zagora tafilalet tafilalet2 figuig",
  SOUSS_MASSA:
    "imsouane agadir mirleft guelmim east2 tata zagora foumZguid taliouine toubkal tizi",
  GUELMIM_OUED_NOUN: "mirleft tanTan akhfennir assa east1 east2 guelmim",
  LAAYOUNE_SAKIA_EL_HAMRA:
    "akhfennir tarfaya laayoune boujdour cape galtat south4 smara smara2 east1 assa",
  DAKHLA_OUED_ED_DAHAB:
    "cape dakhla lagouira south south2 south3 south4 galtat",
};

export const mapSize = { width: 760, height: 820 };

/** The scale of a degree of longitude is the one of the middle of the country. */
function project(name: string): Point {
  const [longitude, latitude] = corners[name];
  return [(longitude + 17.35) * 46, (36.1 - latitude) * 53];
}

export const regions = Object.entries(outlines).map(([code, outline]) => {
  const points = outline.split(" ").map(project);
  return {
    code: code as Region,
    points: points.map((point) => point.map(Math.round).join(",")).join(" "),
    center: centroid(points),
  };
});

export function centerOf(region: Region): Point {
  return regions.find(({ code }) => code === region)!.center;
}

/** South-west and north-east corners, to open the map of the world on a region. */
export function boundsOf(region: Region): [Point, Point] {
  const points = outlines[region].split(" ").map((name) => corners[name]);
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ];
}

/** Centre of gravity of the surface: it falls inside, unlike the mean of the corners. */
function centroid(points: Point[]): Point {
  let area = 0;
  let [x, y] = [0, 0];
  points.forEach(([x1, y1], index) => {
    const [x2, y2] = points[(index + 1) % points.length];
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    x += (x1 + x2) * cross;
    y += (y1 + y2) * cross;
  });
  return [Math.round(x / (3 * area)), Math.round(y / (3 * area))];
}
