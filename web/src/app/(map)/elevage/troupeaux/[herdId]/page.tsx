import { HerdSheet } from "@/components/livestock/herd-sheet";
import { readHerd } from "@/lib/livestock";

export default async function HerdPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]">) {
  return <HerdSheet herd={await readHerd((await params).herdId)} />;
}
