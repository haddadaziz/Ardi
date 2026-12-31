import { LaborPriceForm } from "@/components/tasks/labor-price-form";
import { readTask } from "@/lib/field-work";

export default async function LaborPricePage({
  params,
}: PageProps<"/interventions/[taskId]/main-d-oeuvre">) {
  const { taskId } = await params;
  return <LaborPriceForm task={await readTask(taskId)} />;
}
