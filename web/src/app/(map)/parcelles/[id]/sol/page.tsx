import { SoilPanel } from "@/components/soil/soil-panel";
import { readParcelSoil } from "@/lib/parcel-soil";

export default async function SoilPage({
  params,
  searchParams,
}: PageProps<"/parcelles/[id]/sol">) {
  const [{ id }, { culture }] = await Promise.all([params, searchParams]);
  const crop = typeof culture === "string" ? culture : undefined;
  return <SoilPanel id={id} soil={await readParcelSoil(id, crop)} />;
}
