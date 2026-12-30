import { MissingLot } from "@/components/harvests/parts";
import { LotQr } from "@/components/traceability/lot-qr";
import { readLot } from "@/lib/field-work";
import { toQrCode } from "@/lib/public-lots";

export default async function LotQrPage({
  params,
}: PageProps<"/recoltes/[lotId]/qr">) {
  const lot = await readLot((await params).lotId);
  return lot ? <LotQr lot={lot} qr={toQrCode(lot.lotCode)} /> : <MissingLot />;
}
