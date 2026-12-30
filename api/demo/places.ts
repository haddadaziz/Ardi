import type { Polygon, Position } from '../src/common/geo/polygon.js';

/*
 * Drawn over real fields west of Marrakech, so that the outlines follow what the
 * satellite photo shows. The farm itself is invented.
 */
const outline = (...corners: Position[]): Polygon => ({
  type: 'Polygon',
  coordinates: [[...corners, corners[0]]],
});

export const FARM = outline(
  [-7.95457, 31.556604],
  [-7.954123, 31.555801],
  [-7.953657, 31.554775],
  [-7.953275, 31.554021],
  [-7.951243, 31.554514],
  [-7.951305, 31.555518],
  [-7.951919, 31.556118],
  [-7.951787, 31.557064],
  [-7.951843, 31.55789],
  [-7.954298, 31.557668],
  [-7.955036, 31.557604],
);

export const NORTH_WELL = outline(
  [-7.952848, 31.556084],
  [-7.95197, 31.556241],
  [-7.951865, 31.557102],
  [-7.952873, 31.556954],
);

export const MEADOW = outline(
  [-7.95323, 31.555348],
  [-7.951794, 31.555671],
  [-7.951988, 31.556189],
  [-7.953058, 31.555989],
);

export const OLIVE_GROVE = outline(
  [-7.953799, 31.556858],
  [-7.952916, 31.556981],
  [-7.953099, 31.557781],
  [-7.953942, 31.557658],
);

export const GARDEN = outline(
  [-7.95289, 31.557036],
  [-7.952377, 31.557114],
  [-7.952503, 31.557814],
  [-7.95306, 31.557766],
);

export const HILLOCKS = outline(
  [-7.952409, 31.554969],
  [-7.951383, 31.555173],
  [-7.951812, 31.555634],
  [-7.952477, 31.555479],
);

export const GREAT_FIELD = outline(
  [-7.953532, 31.554722],
  [-7.95244, 31.554981],
  [-7.952521, 31.55545],
  [-7.953252, 31.555311],
);
