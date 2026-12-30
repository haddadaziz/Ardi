import { Transform } from 'class-transformer';
import { registerDecorator } from 'class-validator';
import { parsePolygon } from './polygon.js';

export const POLYGON_EXAMPLE = {
  type: 'Polygon',
  coordinates: [
    [
      [-9.2364, 32.2994],
      [-9.2341, 32.2994],
      [-9.2341, 32.3012],
      [-9.2364, 32.3012],
      [-9.2364, 32.2994],
    ],
  ],
};

/** Replaces the outline by its stored form. One that is not valid becomes null, and is refused. */
export const IsPolygon = () => (target: object, propertyName: string) => {
  Transform(({ value }: { value: unknown }) => parsePolygon(value))(
    target,
    propertyName,
  );
  registerDecorator({
    name: 'isPolygon',
    target: target.constructor,
    propertyName,
    validator: {
      validate: (value: unknown) => value != null,
      defaultMessage: () =>
        `${propertyName} must be a closed GeoJSON polygon, without holes or crossing sides`,
    },
  });
};
