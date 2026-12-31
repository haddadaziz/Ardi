import { useFormatter } from "next-intl";

/** "14 janvier": an invitation never lasts long enough to need the year. */
export function useShowInvitationDay() {
  const format = useFormatter();
  return (date: string) =>
    format.dateTime(new Date(date), { day: "numeric", month: "long" });
}
