import { TaskHistory } from "@/components/tasks/task-history";
import { readTasksOf } from "@/lib/field-work";

export default async function ParcelTasksPage({
  params,
}: PageProps<"/parcelles/[id]/travaux">) {
  const { id } = await params;
  return (
    <TaskHistory parcelId={id} tasks={await readTasksOf("parcelId", id)} />
  );
}
