import { ManureForm } from "@/components/livestock/manure-form";
import { todayInMorocco } from "@/lib/days";
import { readHerd } from "@/lib/livestock";

export default async function ManurePage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/fumier">) {
  return (
    <ManureForm
      herd={await readHerd((await params).herdId)}
      today={todayInMorocco()}
    />
  );
}
