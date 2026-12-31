import { RationForm } from "@/components/herd-production/ration-form";
import { readFeeding } from "@/lib/herd-production";

export default async function RationPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/alimentation/ration">) {
  const { herdId } = await params;
  return <RationForm herdId={herdId} feeding={await readFeeding(herdId)} />;
}
