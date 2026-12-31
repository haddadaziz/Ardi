import { GrowthPanel } from "@/components/herd-production/growth-panel";
import { readGrowth } from "@/lib/herd-production";
import { readHerd } from "@/lib/livestock";

export default async function GrowthPage({
  params,
  searchParams,
}: PageProps<"/elevage/troupeaux/[herdId]/pesees">) {
  const [{ herdId }, { animal }] = await Promise.all([params, searchParams]);
  const [growth, herd] = await Promise.all([
    readGrowth(herdId),
    animal ? readHerd(herdId) : null,
  ]);
  return (
    <GrowthPanel
      herdId={herdId}
      growth={growth}
      animal={herd?.animals.find(({ id }) => id === animal)}
    />
  );
}
