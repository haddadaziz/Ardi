import { Icon } from "@/components/map/map-controls";
import type { WeatherAlert } from "@/lib/api";
import { type Sky, skyOf } from "@/lib/weather";

const CLOUD = "M7 15a4 4 0 0 1 .4-8A5.5 5.5 0 0 1 18 8.6 3.3 3.3 0 0 1 17.5 15z";
const MOON = "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z";

const skies: Record<Sky, { path: string; colour: string }> = {
  CLEAR: {
    path: "M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5",
    colour: "text-[#f0c04f]",
  },
  PARTLY: {
    path: "M8 19a3.5 3.5 0 0 1 .3-7A5 5 0 0 1 18 13.4a2.8 2.8 0 0 1-.3 5.6zM5.6 11.5A4 4 0 1 1 12.4 8M8.5 2v1.5M2 8.5h1.5M4 4l1 1M13 4l-1 1",
    colour: "text-[#f0c04f]",
  },
  CLOUDY: {
    path: "M7 18a4 4 0 0 1 .4-8A5.5 5.5 0 0 1 18 11.6 3.3 3.3 0 0 1 17.5 18z",
    colour: "text-muted",
  },
  FOG: { path: `${CLOUD}M5 18.5h14M8 22h8`, colour: "text-muted" },
  RAIN: { path: `${CLOUD}M8 18l-1 3M12.5 18l-1 3M17 18l-1 3`, colour: "text-[#8ccbf2]" },
  SNOW: { path: `${CLOUD}M8 19v.01M12 21v.01M16 19v.01`, colour: "text-ink" },
  STORM: { path: `${CLOUD}M12.5 15l-2.5 4h4l-2.5 4`, colour: "text-[#8ccbf2]" },
};

export function SkyIcon({
  code,
  isNight = false,
  className = "size-6",
}: {
  code: number;
  isNight?: boolean;
  className?: string;
}) {
  const sky = skyOf(code);
  const { path, colour } = skies[sky];
  return isNight && sky === "CLEAR" ? (
    <Icon path={MOON} className={`${className} text-ink`} />
  ) : (
    <Icon path={path} className={`${className} ${colour}`} />
  );
}

const alertPaths: Record<WeatherAlert["type"], string> = {
  RAIN: skies.RAIN.path,
  HEATWAVE:
    "M10 14V5a2.5 2.5 0 0 1 5 0v9a4.5 4.5 0 1 1-5 0zM12.5 8v9M19 5h2M19 9h2",
  LATE_FROST:
    "M12 2v20M3.5 7l17 10M20.5 7l-17 10M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5",
  STRONG_WIND:
    "M3 9h11a3 3 0 1 0-3-3M3 13h15.5a2.8 2.8 0 1 1-2.8 2.8M3 17h7a2.3 2.3 0 1 1-2.3 2.3",
};

export const AlertIcon = ({
  type,
  className,
}: {
  type: WeatherAlert["type"];
  className?: string;
}) => <Icon path={alertPaths[type]} className={className} />;
