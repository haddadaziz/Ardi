import { EditLot } from "@/components/harvests/lot-form";
import { todayInMorocco } from "@/lib/days";
import { readLot } from "@/lib/field-work";

export default async function EditLotPage({
  params,
}: PageProps<"/recoltes/[lotId]/modifier">) {
  return (
    <EditLot
      lot={await readLot((await params).lotId)}
      today={todayInMorocco()}
    />
  );
}
