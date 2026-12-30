import { IssueForm } from "@/components/health/issue-form";
import { todayInMorocco } from "@/lib/days";

export default async function ReportIssuePage({
  params,
}: PageProps<"/parcelles/[id]/sante/signaler">) {
  return <IssueForm parcelId={(await params).id} today={todayInMorocco()} />;
}
