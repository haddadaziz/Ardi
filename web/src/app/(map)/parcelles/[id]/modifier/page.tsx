import { redirect } from "next/navigation";
import { EditParcel } from "@/components/parcels/parcel-editor";
import { requireMember } from "@/lib/session";

export default async function EditParcelPage({
  params,
}: PageProps<"/parcelles/[id]/modifier">) {
  const [{ id }, { role }] = await Promise.all([params, requireMember()]);
  if (role !== "MANAGER") redirect(`/parcelles/${id}`);
  return <EditParcel id={id} />;
}
