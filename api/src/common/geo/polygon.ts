/** Longitude, then latitude, in degrees (WGS 84), as in GeoJSON. */
export type Position = [longitude: number, latitude: number];

export type Polygon = { type: 'Polygon'; coordinates: [Position[]] };

export const MAX_CORNERS = 200;
/** 10 m²: below, the outline is a slip of the finger and not a field. */
export const MIN_HECTARES = 0.001;
/** Beyond, the outline covers a town or a province. */
export const MAX_HECTARES = 10_000;

/** 7 decimals are about a centimetre: more only makes the outline heavier. */
const DECIMALS = 1e7;

// Ellipsoid of the GPS (WGS 84).
const EQUATORIAL_RADIUS = 6_378_137;
const ECCENTRICITY_SQUARED = 0.00669437999014;

/**
 * Reads an outline sent by a browser: a closed GeoJSON polygon without holes, whose
 * sides never cross. Returns it in its stored form, or null when it is not valid.
 */
export function parsePolygon(value: unknown): Polygon | null {
  if (!isRecord(value) || value.type !== 'Polygon') return null;
  if (Object.keys(value).some((key) => key !== 'type' && key !== 'coordinates'))
    return null;
  const { coordinates } = value;
  if (!Array.isArray(coordinates) || coordinates.length !== 1) return null;
  const ring: unknown = coordinates[0];
  if (!Array.isArray(ring)) return null;
  // The first corner is repeated at the end.
  if (ring.length < 4 || ring.length > MAX_CORNERS + 1) return null;
  if (!ring.every(isPosition)) return null;

  const positions = ring.map(round);
  const [first, last] = [positions[0], positions[positions.length - 1]];
  if (!isSame(first, last)) return null;

  const corners = positions.slice(0, -1);
  if (hasCrossingSides(corners)) return null;
  const area = signedHectares(corners);
  if (Math.abs(area) < MIN_HECTARES || Math.abs(area) > MAX_HECTARES)
    return null;

  // GeoJSON asks for an outline that turns counterclockwise.
  if (area < 0) corners.reverse();
  return { type: 'Polygon', coordinates: [[...corners, corners[0]]] };
}

/** Area on the ground, to the square metre. */
export function hectaresOf({ coordinates: [ring] }: Polygon): number {
  const hectares = Math.abs(signedHectares(ring.slice(0, -1)));
  return Math.round(hectares * 10_000) / 10_000;
}

/** Middle of the box around the outline: near enough for a weather forecast. */
export function centerOf({ coordinates: [ring] }: Polygon): Position {
  const middle = (values: number[]) =>
    (Math.min(...values) + Math.max(...values)) / 2;
  return [middle(ring.map(([x]) => x)), middle(ring.map(([, y]) => y))];
}

/**
 * Lays the corners flat around their centre, with the scale of the ellipsoid at that
 * latitude, then applies the shoelace formula. Positive when it turns counterclockwise.
 */
function signedHectares(corners: Position[]): number {
  const [originX, originY] = corners[0];
  const latitude = corners.reduce((sum, [, y]) => sum + y, 0) / corners.length;
  const radians = Math.PI / 180;
  const w = 1 - ECCENTRICITY_SQUARED * Math.sin(latitude * radians) ** 2;
  const metresPerLatitude =
    ((EQUATORIAL_RADIUS * (1 - ECCENTRICITY_SQUARED)) / w ** 1.5) * radians;
  const metresPerLongitude =
    (EQUATORIAL_RADIUS / Math.sqrt(w)) * Math.cos(latitude * radians) * radians;

  let twiceArea = 0;
  corners.forEach(([x1, y1], index) => {
    const [x2, y2] = corners[(index + 1) % corners.length];
    twiceArea +=
      (x1 - originX) * (y2 - originY) - (x2 - originX) * (y1 - originY);
  });
  return (twiceArea * metresPerLatitude * metresPerLongitude) / 2 / 10_000;
}

/** True when two sides touch anywhere else than at the corner they share. */
function hasCrossingSides(corners: Position[]): boolean {
  const count = corners.length;
  const side = (index: number): [Position, Position] => [
    corners[index],
    corners[(index + 1) % count],
  ];
  for (let i = 0; i < count; i++) {
    const [a, b] = side(i);
    const next = corners[(i + 2) % count];
    // A repeated corner, or a side that comes back over the previous one.
    if (isSame(a, b)) return true;
    if (turn(a, b, next) === 0 && isGoingBack(a, b, next)) return true;
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue;
      if (doTouch(a, b, ...side(j))) return true;
    }
  }
  return false;
}

function doTouch(a: Position, b: Position, c: Position, d: Position): boolean {
  const [abc, abd, cda, cdb] = [
    turn(a, b, c),
    turn(a, b, d),
    turn(c, d, a),
    turn(c, d, b),
  ];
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

function isGoingBack(a: Position, b: Position, c: Position): boolean {
  return (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0;
}

/** For a point already known to be on the line a-b. */
function isWithin(a: Position, b: Position, point: Position): boolean {
  return [0, 1].every(
    (axis) =>
      point[axis] >= Math.min(a[axis], b[axis]) &&
      point[axis] <= Math.max(a[axis], b[axis]),
  );
}

function isPosition(value: unknown): value is Position {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((number) => Number.isFinite(number)) &&
    Math.abs(value[0] as number) <= 180 &&
    // The poles have no fields, and the projection of the map stops here.
    Math.abs(value[1] as number) <= 85
  );
}

const isSame = (a: Position, b: Position) => a[0] === b[0] && a[1] === b[1];

const round = ([x, y]: Position): Position => [
  Math.round(x * DECIMALS) / DECIMALS,
  Math.round(y * DECIMALS) / DECIMALS,
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
