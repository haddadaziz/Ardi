import { MissingAnimalLot } from "@/components/animal-lots/parts";
import { AnimalLotQr } from "@/components/traceability/lot-qr";
import { readAnimalLot } from "@/lib/herd-production";
import { toQrCode } from "@/lib/public-lots";

export default async function AnimalLotQrPage({
  params,
}: PageProps<"/elevage/lots/[lotId]/qr">) {
  const lot = await readAnimalLot((await params).lotId);
  return lot ? (
    <AnimalLotQr lot={lot} qr={toQrCode(lot.lotCode)} />
  ) : (
    <MissingAnimalLot />
  );
}
