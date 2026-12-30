import type { Polygon, Position } from "./api";

export const MAX_CORNERS = 200;
const MIN_HECTARES = 0.001;
const MAX_HECTARES = 10_000;

// Ellipsoid of the GPS (WGS 84), as in the API.
const EQUATORIAL_RADIUS = 6_378_137;
const ECCENTRICITY_SQUARED = 0.00669437999014;
const RADIANS = Math.PI / 180;

/** Metres on the ground for a degree of longitude and of latitude, at this latitude. */
export function metresPerDegree(latitude: number): Position {
  const w = 1 - ECCENTRICITY_SQUARED * Math.sin(latitude * RADIANS) ** 2;
  return [
    (EQUATORIAL_RADIUS / Math.sqrt(w)) * Math.cos(latitude * RADIANS) * RADIANS,
    ((EQUATORIAL_RADIUS * (1 - ECCENTRICITY_SQUARED)) / w ** 1.5) * RADIANS,
  ];
}

/** Area shown while drawing. The one that counts is calculated by the API. */
export function hectaresOf(corners: Position[]): number {
  if (corners.length < 3) return 0;
  const [originX, originY] = corners[0];
  const middle = corners.reduce((sum, [, y]) => sum + y, 0) / corners.length;
  const [perLongitude, perLatitude] = metresPerDegree(middle);
  let twiceArea = 0;
  corners.forEach(([x1, y1], index) => {
    const [x2, y2] = corners[(index + 1) % corners.length];
    twiceArea +=
      (x1 - originX) * (y2 - originY) - (x2 - originX) * (y1 - originY);
  });
  return Math.abs(twiceArea * perLongitude * perLatitude) / 2 / 10_000;
}

export type OutlineProblem = "crossing" | "tooSmall" | "tooLarge";

/** What the API would refuse. An outline still open is not checked on its last side. */
export function findProblem(
  corners: Position[],
  isClosed: boolean,
): OutlineProblem | null {
  if (hasCrossingSides(corners, isClosed)) return "crossing";
  if (!isClosed) return null;
  const hectares = hectaresOf(corners);
  if (hectares < MIN_HECTARES) return "tooSmall";
  return hectares > MAX_HECTARES ? "tooLarge" : null;
}

function hasCrossingSides(corners: Position[], isClosed: boolean): boolean {
  const count = corners.length;
  const sides = isClosed ? count : count - 1;
  const at = (index: number) => corners[index % count];
  for (let i = 0; i < sides; i++) {
    for (let j = i + 2; j < sides; j++) {
      if (isClosed && i === 0 && j === count - 1) continue;
      if (doTouch(at(i), at(i + 1), at(j), at(j + 1))) return true;
    }
  }
  return false;
}

function doTouch(a: Position, b: Position, c: Position, d: Position): boolean {
  const [abc, abd] = [turn(a, b, c), turn(a, b, d)];
  const [cda, cdb] = [turn(c, d, a), turn(c, d, b)];
  if (abc !== abd && cda !== cdb) return true;
  return (
    (abc === 0 && isWithin(a, b, c)) ||
    (abd === 0 && isWithin(a, b, d)) ||
    (cda === 0 && isWithin(c, d, a)) ||
    (cdb === 0 && isWithin(c, d, b))
  );
}

/** Side of the line a-b where c is: 1 on the left, -1 on the right, 0 on the line. */
function turn(a: Position, b: Position, c: Position): number {
  return Math.sign(
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
  );
}

/** For a point already known to be on the line a-b. */
function isWithin(a: Position, b: Position, point: Position): boolean {
  return [0, 1].every(
    (axis) =>
      point[axis] >= Math.min(a[axis], b[axis]) &&
      point[axis] <= Math.max(a[axis], b[axis]),
  );
}

export type Bounds = [southWest: Position, northEast: Position];

export function boundsOfPoints(points: Position[]): Bounds {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  return [
    [Math.min(...xs), Math.min(...ys)],
    [Math.max(...xs), Math.max(...ys)],
  ];
}

export const centerOfBounds = ([
  [west, south],
  [east, north],
]: Bounds): Position => [(west + east) / 2, (south + north) / 2];

/** The corners of a stored outline, without the first one repeated at the end. */
export const cornersOf = (polygon: Polygon) =>
  polygon.coordinates[0].slice(0, -1);

/** Corners in metres around a point: x to the east, y to the north. */
export function toMetres(corners: Position[], origin: Position): Position[] {
  const [perLongitude, perLatitude] = metresPerDegree(origin[1]);
  return corners.map(([x, y]) => [
    (x - origin[0]) * perLongitude,
    (y - origin[1]) * perLatitude,
  ]);
}

/** Direction of the longest side, in radians from the east: the rows follow it. */
export function longestSideAngle(corners: Position[]): number {
  const sides = corners.map(([x1, y1], index) => {
    const [x2, y2] = corners[(index + 1) % corners.length];
    return {
      length: Math.hypot(x2 - x1, y2 - y1),
      angle: Math.atan2(y2 - y1, x2 - x1),
    };
  });
  return sides.reduce((a, b) => (b.length > a.length ? b : a)).angle;
}

/** A point where a label stands on the field, even when the field is concave. */
export function labelPointOf(corners: Position[]): Position {
  const [[west, south], [east, north]] = boundsOfPoints(corners);
  const steps = 16;
  let best: { point: Position; distance: number } | null = null;
  const ratio = Math.cos(((south + north) / 2) * RADIANS);
  const flat = corners.map(([x, y]): Position => [x * ratio, y]);
  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      const point: Position = [
        west + ((east - west) * i) / steps,
        south + ((north - south) * j) / steps,
      ];
      const distance = depthInside([point[0] * ratio, point[1]], flat);
      if (distance > (best?.distance ?? 0)) best = { point, distance };
    }
  }
  return best?.point ?? corners[0];
}

/** Distance to the nearest side: positive inside the outline, negative outside. */
export function depthInside([x, y]: Position, corners: Position[]): number {
  let isInside = false;
  let nearest = Infinity;
  corners.forEach(([x1, y1], index) => {
    const [x2, y2] = corners[(index + 1) % corners.length];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) {
      isInside = !isInside;
    }
    const [dx, dy] = [x2 - x1, y2 - y1];
    const length = dx * dx + dy * dy;
    const along = length
      ? Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / length))
      : 0;
    nearest = Math.min(
      nearest,
      Math.hypot(x - x1 - along * dx, y - y1 - along * dy),
    );
  });
  return isInside ? nearest : -nearest;
}

/** Metres left to a hand that follows the edge of the farm. */
const EDGE_TOLERANCE = 15;

export function isBeyond(corners: Position[], outline: Position[]): boolean {
  const origin = outline[0];
  const limits = toMetres(outline, origin);
  return toMetres(corners, origin).some(
    (corner) => depthInside(corner, limits) < -EDGE_TOLERANCE,
  );
}
