import { redirect } from "next/navigation";
import { DomainEditor } from "@/components/farm/domain-editor";
import { requireMember } from "@/lib/session";

export default async function DomainPage() {
  const { role } = await requireMember();
  if (role !== "MANAGER") redirect("/");
  return <DomainEditor />;
}
