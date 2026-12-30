"use client";

import { Suspense } from "react";
import { useWeather } from "@/components/map/map-context";
import { groupAlerts } from "@/lib/weather";
import { AlertCard } from "./alert-card";

/** Water and air for the animals before a hot day. */
export const BuildingAlerts = ({ id }: { id: string }) => (
  <Suspense>
    <Alerts id={id} />
  </Suspense>
);

function Alerts({ id }: { id: string }) {
  const place = useWeather()?.buildings.find((place) => place.id === id);
  const alerts = place ? groupAlerts([], [place]) : [];
  if (alerts.length === 0) return null;
  return (
    <ul className="space-y-2">
      {alerts.map((alert) => (
        <AlertCard key={alert.key} alert={alert} />
      ))}
    </ul>
  );
}
