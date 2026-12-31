import { BirthForm } from "@/components/herd-production/birth-form";
import { todayInMorocco } from "@/lib/days";
import { readBreedings } from "@/lib/herd-production";

export default async function BirthPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/reproduction/[breedingId]/mise-bas">) {
  const { herdId, breedingId } = await params;
  const breedings = await readBreedings(herdId);
  return (
    <BirthForm
      breeding={breedings?.find(({ id }) => id === breedingId)}
      today={todayInMorocco()}
    />
  );
}
