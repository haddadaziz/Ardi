import { redirect } from "next/navigation";
import { ItemForm } from "@/components/stock/item-form";
import { requireMember } from "@/lib/session";

export default async function NewStockItemPage() {
  const user = await requireMember();
  if (user.role !== "MANAGER") redirect("/stocks");
  return <ItemForm />;
}
