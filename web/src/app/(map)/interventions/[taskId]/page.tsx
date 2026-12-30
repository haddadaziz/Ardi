import { TaskSheet } from "@/components/tasks/task-sheet";
import { readTask } from "@/lib/field-work";

export default async function TaskPage({
  params,
}: PageProps<"/interventions/[taskId]">) {
  return <TaskSheet task={await readTask((await params).taskId)} />;
}
