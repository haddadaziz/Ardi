import { TaskPanel } from "@/components/tasks/task-panel";
import { todayInMorocco } from "@/lib/days";

export default function TasksPage() {
  return <TaskPanel today={todayInMorocco()} />;
}
