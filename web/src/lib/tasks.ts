import type { Task } from "./api";
import { todayInMorocco } from "./days";

export const isOpen = ({ status }: Task) =>
  status === "TODO" || status === "IN_PROGRESS";

/** Still to do, and its day is over. */
export const isLate = (task: Task) =>
  isOpen(task) && task.scheduledDate < todayInMorocco();

/** A dose reads better short, except the smallest ones. */
export const roundDose = (dose: number) =>
  Number(dose.toFixed(dose < 0.1 ? 3 : 2));

/** The day it was done counts, or the day it is planned until then. */
export const dayOf = ({ completedOn, scheduledDate }: Task) =>
  completedOn ?? scheduledDate;
