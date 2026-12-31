import { FeedingPanel } from "@/components/herd-production/feeding-panel";
import { todayInMorocco } from "@/lib/days";
import { readFeeding } from "@/lib/herd-production";

export default async function FeedingPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/alimentation">) {
  const { herdId } = await params;
  return (
    <FeedingPanel
      herdId={herdId}
      feeding={await readFeeding(herdId)}
      today={todayInMorocco()}
    />
  );
}
