import { redirect } from "next/navigation";
import { ParcelEditor } from "@/components/parcels/parcel-editor";
import { requireMember } from "@/lib/session";

export default async function NewParcelPage() {
  const { role } = await requireMember();
  if (role !== "MANAGER") redirect("/");
  return <ParcelEditor />;
}
