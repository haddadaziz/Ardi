import { HerdHealthPanel } from "@/components/animal-health/herd-health-panel";
import { readCares, readHerdHealth } from "@/lib/field-work";
import { readHerd } from "@/lib/livestock";

export default async function HerdHealthPage({
  params,
  searchParams,
}: PageProps<"/elevage/troupeaux/[herdId]/sante">) {
  const [{ herdId }, { animal }] = await Promise.all([params, searchParams]);
  const [health, cares, herd] = await Promise.all([
    readHerdHealth(herdId),
    readCares(herdId),
    animal ? readHerd(herdId) : null,
  ]);
  return (
    <HerdHealthPanel
      herdId={herdId}
      health={health}
      cares={cares}
      animal={herd?.animals.find(({ id }) => id === animal)}
    />
  );
}
