import { hectaresOf, parsePolygon, type Position } from './polygon.js';

const polygon = (...corners: Position[]) => ({
  type: 'Polygon',
  coordinates: [[...corners, corners[0]]],
});

// About 189 m by 200 m, near Safi.
const [A, B, C, D]: Position[] = [
  [-9.236, 32.3],
  [-9.234, 32.3],
  [-9.234, 32.3018],
  [-9.236, 32.3018],
];

describe('parsePolygon', () => {
  it('accepts a field, and always turns it counterclockwise', () => {
    const field = parsePolygon(polygon(A, B, C, D));
    expect(field?.coordinates[0]).toEqual([A, B, C, D, A]);
    expect(parsePolygon(polygon(D, C, B, A))?.coordinates[0]).toEqual([
      A,
      B,
      C,
      D,
      A,
    ]);
  });

  it('accepts a concave field, and a corner in the middle of a side', () => {
    expect(
      parsePolygon(polygon(A, B, C, [-9.2355, 32.3003], D)),
    ).not.toBeNull();
    expect(parsePolygon(polygon(A, [-9.235, 32.3], B, C, D))).not.toBeNull();
  });

  it('rounds the coordinates to the centimetre', () => {
    const field = parsePolygon(polygon([-9.23600000004, 32.3], B, C, D));
    expect(field?.coordinates[0][0]).toEqual(A);
  });

  it.each([
    ['nothing', undefined],
    ['another shape', { type: 'Point', coordinates: A }],
    ['two corners', polygon(A, B)],
    ['an open outline', { type: 'Polygon', coordinates: [[A, B, C, D]] }],
    ['crossing sides', polygon(A, C, B, D)],
    ['a repeated corner', polygon(A, B, B, C, D)],
    ['corners on a line', polygon(A, [-9.235, 32.3], B)],
    ['a side that comes back', polygon(A, B, [-9.235, 32.3], C, D)],
    ['a side through a corner', polygon(A, B, C, [-9.235, 32.3], D)],
    [
      'a hole',
      {
        type: 'Polygon',
        coordinates: [
          [A, B, C, D, A],
          [A, B, C, A],
        ],
      },
    ],
    ['text', { type: 'Polygon', coordinates: [['a', 'b', 'c', 'a']] }],
    ['an altitude', { type: 'Polygon', coordinates: [[[...A, 10], B, C, A]] }],
    ['a place out of the world', polygon([-190, 32], B, C)],
    ['an unknown property', { ...polygon(A, B, C, D), bbox: [] }],
    ['a tiny outline', polygon(A, [-9.23599, 32.3], [-9.23599, 32.30001])],
    ['a whole province', polygon([-9, 32], [-8, 32], [-8, 33], [-9, 33])],
    [
      'too many corners',
      polygon(
        ...Array.from({ length: 201 }, (_, index): Position => {
          const angle = (index / 201) * 2 * Math.PI;
          return [-9 + Math.cos(angle) / 500, 32 + Math.sin(angle) / 500];
        }),
      ),
    ],
  ])('refuses %s', (_, value) => {
    expect(parsePolygon(value)).toBeNull();
  });
});

describe('hectaresOf', () => {
  const hectares = (...corners: Position[]) =>
    hectaresOf(parsePolygon(polygon(...corners))!);

  it('measures a field on the ellipsoid of the GPS', () => {
    // Length of a degree at 32.3009° N, from the series published for WGS 84.
    const latitude = (32.3009 * Math.PI) / 180;
    const perLatitude =
      111_132.954 -
      559.822 * Math.cos(2 * latitude) +
      1.175 * Math.cos(4 * latitude);
    const perLongitude =
      111_412.84 * Math.cos(latitude) -
      93.5 * Math.cos(3 * latitude) +
      0.118 * Math.cos(5 * latitude);
    const expected = (0.002 * perLongitude * 0.0018 * perLatitude) / 10_000;
    expect(hectares(A, B, C, D)).toBeCloseTo(expected, 3);
  });

  it('halves a field cut along its diagonal', () => {
    expect(hectares(A, B, C)).toBeCloseTo(hectares(A, B, C, D) / 2, 3);
  });
});
