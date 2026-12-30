import { EditTask } from "@/components/tasks/task-form";
import type { Member } from "@/lib/api";
import { readTask } from "@/lib/field-work";
import { readAsUser } from "@/lib/session";

export default async function EditTaskPage({
  params,
}: PageProps<"/interventions/[taskId]/modifier">) {
  const { taskId } = await params;
  const [task, members] = await Promise.all([
    readTask(taskId),
    readAsUser<Member[]>("/farms/mine/members"),
  ]);
  return <EditTask task={task} members={members} />;
}
