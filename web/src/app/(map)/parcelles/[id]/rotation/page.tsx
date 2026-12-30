import { RotationPanel } from "@/components/rotation/rotation-panel";
import { todayInMorocco } from "@/lib/days";
import { readNextCrops } from "@/lib/next-crops";

export default async function RotationPage({
  params,
}: PageProps<"/parcelles/[id]/rotation">) {
  const { id } = await params;
  const { suggestions } = await readNextCrops(id);
  return (
    <RotationPanel id={id} suggestions={suggestions} today={todayInMorocco()} />
  );
}
