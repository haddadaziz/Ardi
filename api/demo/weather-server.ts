import { createServer } from 'node:http';

/*
 * Stands in for Open-Meteo, to show the weather alerts on a calm day. Its answers have
 * the same shape, and the same week for every place: rain, strong wind, heat, then frost.
 */
const DAY = 86_400_000;
const WEEK = [
  { code: 2, min: 9, max: 21, rain: 0, chance: 5, gusts: 22 },
  { code: 63, min: 10, max: 17, rain: 24, chance: 90, gusts: 38 },
  { code: 3, min: 8, max: 18, rain: 0, chance: 20, gusts: 74 },
  { code: 1, min: 11, max: 27, rain: 0, chance: 0, gusts: 25 },
  { code: 0, min: 19, max: 40, rain: 0, chance: 0, gusts: 35 },
  { code: 0, min: 21, max: 41, rain: 0, chance: 0, gusts: 30 },
  { code: 1, min: 0, max: 15, rain: 0, chance: 0, gusts: 15 },
];

export function simulateForecast() {
  const column = (name: keyof (typeof WEEK)[number]) =>
    WEEK.map((day) => day[name]);
  return {
    current: {
      is_day: 1,
      temperature_2m: 19,
      relative_humidity_2m: 58,
      wind_speed_10m: 12,
      weather_code: 2,
    },
    daily: {
      time: WEEK.map((_, index) =>
        new Date(Date.now() + index * DAY).toLocaleDateString('en-CA', {
          timeZone: 'Africa/Casablanca',
        }),
      ),
      weather_code: column('code'),
      temperature_2m_min: column('min'),
      temperature_2m_max: column('max'),
      precipitation_sum: column('rain'),
      precipitation_probability_max: column('chance'),
      wind_gusts_10m_max: column('gusts'),
    },
  };
}

if (import.meta.main) {
  const port = Number(process.env.DEMO_WEATHER_PORT ?? 3002);
  createServer(({ url = '/' }, response) => {
    const { searchParams } = new URL(url, 'http://localhost');
    const places = (searchParams.get('latitude') ?? '').split(',');
    const forecasts = places.map(simulateForecast);
    response.setHeader('content-type', 'application/json');
    // Like Open-Meteo: a single place comes alone, several come in a list.
    response.end(JSON.stringify(places.length > 1 ? forecasts : forecasts[0]));
  }).listen(port, () =>
    console.log(`Météo simulée sur http://localhost:${port}`),
  );
}
