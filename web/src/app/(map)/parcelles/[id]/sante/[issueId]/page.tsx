import { redirect } from "next/navigation";
import { IssueForm } from "@/components/health/issue-form";
import { todayInMorocco } from "@/lib/days";
import { readIssues } from "@/lib/field-work";

export default async function EditIssuePage({
  params,
}: PageProps<"/parcelles/[id]/sante/[issueId]">) {
  const { id, issueId } = await params;
  const issue = (await readIssues(id)).find(({ id }) => id === issueId);
  if (!issue) redirect(`/parcelles/${id}/sante`);
  return <IssueForm parcelId={id} issue={issue} today={todayInMorocco()} />;
}
