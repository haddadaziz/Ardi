import { FinishTask } from "@/components/tasks/task-form";
import { todayInMorocco } from "@/lib/days";
import { readTask } from "@/lib/field-work";

export default async function FinishTaskPage({
  params,
}: PageProps<"/interventions/[taskId]/terminer">) {
  return (
    <FinishTask
      task={await readTask((await params).taskId)}
      today={todayInMorocco()}
    />
  );
}
