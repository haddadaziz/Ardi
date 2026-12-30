import { ParcelWeather } from "@/components/weather/parcel-weather";

export default async function ParcelWeatherPage({
  params,
}: PageProps<"/parcelles/[id]/meteo">) {
  return <ParcelWeather id={(await params).id} />;
}
