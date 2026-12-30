import { LotForm } from "@/components/harvests/lot-form";
import { todayInMorocco } from "@/lib/days";

export default async function NewLotPage({
  searchParams,
}: PageProps<"/recoltes/nouvelle">) {
  const query = await searchParams;
  const read = (name: string) => {
    const value = query[name];
    return typeof value === "string" ? value : undefined;
  };
  return (
    <LotForm
      today={todayInMorocco()}
      start={{ parcelId: read("parcelle"), day: read("date") }}
    />
  );
}
