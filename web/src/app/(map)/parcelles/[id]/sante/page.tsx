import { HealthPanel } from "@/components/health/health-panel";
import { readIssues } from "@/lib/field-work";

export default async function HealthPage({
  params,
}: PageProps<"/parcelles/[id]/sante">) {
  const { id } = await params;
  return <HealthPanel id={id} issues={await readIssues(id)} />;
}
