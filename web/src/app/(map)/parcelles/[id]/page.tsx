import { ParcelSheet } from "@/components/parcels/parcel-sheet";

export default async function ParcelPage({
  params,
}: PageProps<"/parcelles/[id]">) {
  const { id } = await params;
  return <ParcelSheet id={id} />;
}
