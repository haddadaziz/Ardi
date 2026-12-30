import type { PlaceWeather, Weather, WeatherAlert } from "./api";

export type Sky =
  "CLEAR" | "PARTLY" | "CLOUDY" | "FOG" | "RAIN" | "SNOW" | "STORM";

/** From the codes of the World Meteorological Organization. */
export function skyOf(code: number): Sky {
  if (code >= 95) return "STORM";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "SNOW";
  if (code >= 51) return "RAIN";
  if (code >= 45) return "FOG";
  return code <= 1 ? "CLEAR" : code === 2 ? "PARTLY" : "CLOUDY";
}

type AlertPlace = Pick<WeatherAlert, "stage" | "advice"> & {
  id: string;
  kind: "parcel" | "building";
};

/** The same weather over several places: a single card. */
export type AlertGroup = Omit<WeatherAlert, "stage" | "advice"> & {
  key: string;
  places: AlertPlace[];
};

const severities = ["LOW", "MEDIUM", "HIGH"];

/** The next one first, and the gravest first on the same day. */
export function groupAlerts(
  parcels: PlaceWeather[],
  buildings: PlaceWeather[],
): AlertGroup[] {
  const groups: AlertGroup[] = [];
  const add = (kind: AlertPlace["kind"], { id, alerts }: PlaceWeather) => {
    for (const { stage, advice, ...alert } of alerts) {
      const { type, from, to, value, severity } = alert;
      const place = { id, kind, stage, advice };
      // A crop can fear one more day of the same cold than its neighbour.
      const group = groups.find(
        (group) =>
          group.type === type &&
          group.places[0].kind === kind &&
          group.from <= to &&
          from <= group.to,
      );
      if (!group) {
        const key = [kind, type, id, from].join();
        groups.push({ ...alert, key, places: [place] });
        continue;
      }
      if (from < group.from) group.from = from;
      if (to > group.to) group.to = to;
      group.places.push(place);
      group.tasks = [...group.tasks, ...alert.tasks];
      group.value =
        type === "LATE_FROST"
          ? Math.min(group.value, value)
          : Math.max(group.value, value);
      if (severities.indexOf(severity) > severities.indexOf(group.severity)) {
        group.severity = severity;
      }
    }
  };
  parcels.forEach((place) => add("parcel", place));
  buildings.forEach((place) => add("building", place));
  return groups.sort(
    (a, b) =>
      a.from.localeCompare(b.from) ||
      severities.indexOf(b.severity) - severities.indexOf(a.severity),
  );
}

/** A small rain is worth a word, not a badge. */
export const urgentAlerts = ({ parcels, buildings }: Weather) =>
  groupAlerts(parcels, buildings).filter(({ severity }) => severity !== "LOW");
