import { DistributionForm } from "@/components/herd-production/distribution-form";
import { todayInMorocco } from "@/lib/days";
import { readFeeding } from "@/lib/herd-production";

export default async function DistributionPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/alimentation/distribuer">) {
  const { herdId } = await params;
  return (
    <DistributionForm
      herdId={herdId}
      feeding={await readFeeding(herdId)}
      today={todayInMorocco()}
    />
  );
}
