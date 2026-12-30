import { BreedingPanel } from "@/components/herd-production/breeding-panel";
import { todayInMorocco } from "@/lib/days";
import { readBreedings } from "@/lib/herd-production";
import { readHerd } from "@/lib/livestock";

export default async function BreedingPage({
  params,
  searchParams,
}: PageProps<"/elevage/troupeaux/[herdId]/reproduction">) {
  const [{ herdId }, { animal }] = await Promise.all([params, searchParams]);
  const [breedings, herd] = await Promise.all([
    readBreedings(herdId),
    animal ? readHerd(herdId) : null,
  ]);
  return (
    <BreedingPanel
      herdId={herdId}
      breedings={breedings}
      animal={herd?.animals.find(({ id }) => id === animal)}
      today={todayInMorocco()}
    />
  );
}
