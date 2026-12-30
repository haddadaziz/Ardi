export type Crop = "wheat" | "alfalfa" | "olive" | "citrus" | "fallow" | "potato";
export type Rows = "crop" | "furrow" | "tree";

type Point = [x: number, y: number];

export const rowsOf: Record<Crop, Rows> = {
  wheat: "crop",
  alfalfa: "crop",
  olive: "tree",
  citrus: "tree",
  fallow: "furrow",
  potato: "furrow",
};

/** Original drawing of fields seen from above, free of any satellite image licence. */
const drawing: [points: string, fill: string, crop: Crop][] = [
  ["0,0 210,0 262,196 0,236", "#2f5a33", "alfalfa"],
  ["222,0 520,0 548,150 274,192", "#8f6a4b", "fallow"],
  ["532,0 838,0 822,212 560,150", "#3b6a37", "olive"],
  ["850,0 1130,0 1172,232 834,214", "#a07a57", "potato"],
  ["1142,0 1440,0 1440,262 1184,234", "#2a5130", "citrus"],
  ["0,248 264,208 318,436 0,482", "#7c5b40", "olive"],
  ["276,204 548,162 586,392 330,434", "#93704f", "potato"],
  ["560,162 822,224 806,452 598,392", "#478540", "wheat"],
  ["834,226 1172,244 1204,470 818,454", "#2f6335", "alfalfa"],
  ["1184,246 1440,274 1440,510 1216,472", "#8a6647", "potato"],
  ["0,494 320,448 372,690 0,742", "#a07a57", "fallow"],
  ["332,446 588,404 640,664 384,690", "#356b38", "alfalfa"],
  ["600,404 806,464 792,694 652,664", "#2c5631", "citrus"],
  ["818,466 1204,482 1236,722 804,696", "#7f5f43", "olive"],
  ["1216,484 1440,522 1440,760 1248,722", "#3c7239", "wheat"],
  ["0,754 374,702 402,900 0,900", "#9a7552", "fallow"],
  ["386,702 640,676 676,900 414,900", "#2b5530", "olive"],
  ["652,676 792,706 804,708 1010,722 1022,900 688,900", "#3d7439", "alfalfa"],
  ["1022,722 1236,734 1440,772 1440,900 1034,900", "#8d694a", "fallow"],
];

export const fields = drawing.map(([points, fill, crop]) => {
  const corners = points
    .split(" ")
    .map((point) => point.split(",").map(Number) as Point);
  return { points, fill, crop, center: center(corners), hectares: hectares(corners) };
});

function center(corners: Point[]): Point {
  const mean = (axis: 0 | 1) =>
    corners.reduce((sum, corner) => sum + corner[axis], 0) / corners.length;
  return [mean(0), mean(1)];
}

/** Shoelace formula, with one metre per unit of the drawing. */
function hectares(corners: Point[]): number {
  const doubled = corners.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = corners[(index + 1) % corners.length];
    return sum + x * nextY - nextX * y;
  }, 0);
  return Math.abs(doubled) / 2 / 10_000;
}
