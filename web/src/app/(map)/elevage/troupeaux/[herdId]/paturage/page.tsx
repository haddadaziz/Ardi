import { GrazingForm } from "@/components/livestock/grazing-form";
import { todayInMorocco } from "@/lib/days";

export default async function GrazingPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/paturage">) {
  return <GrazingForm id={(await params).herdId} today={todayInMorocco()} />;
}
