import { JournalPanel } from "@/components/stock/journal-panel";
import type { StockJournal } from "@/lib/api";
import { readAsUser } from "@/lib/session";

export default async function StockJournalPage({
  searchParams,
}: PageProps<"/stocks/journal">) {
  const { avant } = await searchParams;
  const before =
    typeof avant === "string" && /^[1-9]\d{0,8}$/.test(avant) ? avant : null;
  return (
    <JournalPanel
      journal={await readAsUser<StockJournal>(
        `/stock/movements${before ? `?before=${before}` : ""}`,
      )}
      isLatest={!before}
    />
  );
}
