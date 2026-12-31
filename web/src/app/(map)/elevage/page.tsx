import { LivestockPanel } from "@/components/livestock/livestock-panel";
import { todayInMorocco } from "@/lib/days";
import { readExpectedBirths } from "@/lib/herd-production";

export default async function LivestockPage() {
  return (
    <LivestockPanel
      births={await readExpectedBirths()}
      today={todayInMorocco()}
    />
  );
}
