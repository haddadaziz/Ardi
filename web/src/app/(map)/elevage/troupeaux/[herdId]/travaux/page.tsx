import { TaskHistory } from "@/components/tasks/task-history";
import { readTasksOf } from "@/lib/field-work";

export default async function HerdTasksPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/travaux">) {
  const { herdId } = await params;
  return (
    <TaskHistory herdId={herdId} tasks={await readTasksOf("herdId", herdId)} />
  );
}
