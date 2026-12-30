import { CalendarPanel } from "@/components/tasks/calendar-panel";
import type { Task } from "@/lib/api";
import { todayInMorocco } from "@/lib/days";
import { readAsUser } from "@/lib/session";

export default async function CalendarPage({
  searchParams,
}: PageProps<"/interventions/calendrier">) {
  const { mois } = await searchParams;
  const today = todayInMorocco();
  const month =
    typeof mois === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(mois)
      ? mois
      : today.slice(0, 7);
  return (
    <CalendarPanel
      key={month}
      month={month}
      tasks={await readAsUser<Task[]>(`/tasks?month=${month}`)}
      today={today}
    />
  );
}
