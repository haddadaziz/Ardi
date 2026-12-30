import { TaskForm } from "@/components/tasks/task-form";
import { targetOf } from "@/components/tasks/task-types";
import type { Member } from "@/lib/api";
import { todayInMorocco } from "@/lib/days";
import { readAsUser } from "@/lib/session";

export default async function NewTaskPage({
  searchParams,
}: PageProps<"/interventions/nouvelle">) {
  const query = await searchParams;
  const read = (name: string) => {
    const value = query[name];
    return typeof value === "string" ? value : undefined;
  };
  const animal = read("animal");
  return (
    <TaskForm
      members={await readAsUser<Member[]>("/farms/mine/members")}
      day={todayInMorocco()}
      start={{
        target: targetOf({
          parcelId: read("parcelle") ?? null,
          herdId: read("troupeau") ?? null,
        }),
        type: read("type"),
        title: read("titre")?.slice(0, 80),
        animal: animal ? { id: animal, tagNumber: "" } : undefined,
      }}
    />
  );
}
