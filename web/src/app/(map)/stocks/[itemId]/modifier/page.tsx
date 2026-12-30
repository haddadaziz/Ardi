import { redirect } from "next/navigation";
import { EditItem } from "@/components/stock/item-form";
import { requireMember } from "@/lib/session";
import { readStockItem } from "@/lib/stock";

export default async function EditStockItemPage({
  params,
}: PageProps<"/stocks/[itemId]/modifier">) {
  const [{ itemId }, user] = await Promise.all([params, requireMember()]);
  if (user.role !== "MANAGER") redirect(`/stocks/${itemId}`);
  return <EditItem item={await readStockItem(itemId)} />;
}
