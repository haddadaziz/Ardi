"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { saveOutline } from "@/app/farm-actions";
import { DrawingSteps } from "@/components/drawing/drawing-steps";
import { OutlineHeader } from "@/components/drawing/outline-header";
import { useDrawing } from "@/components/drawing/use-drawing";
import type { Draft } from "@/components/map/draft";
import { useFarmMap } from "@/components/map/map-context";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import { findProblem } from "@/lib/geometry";

/** The outline of the whole farm, on which its parcels are then drawn. */
export function DomainEditor() {
  const t = useTranslations("Domain");
  const { farm } = useFarmMap();
  const router = useRouter();
  const draft = useDrawing({
    target: "farm",
    polygon: farm.outline,
    onCancel: () => router.push("/"),
  });
  if (!draft) return null;
  if (draft.isClosed) return <DomainForm draft={draft} />;
  return (
    <DrawingSteps
      draft={draft}
      title={t("title")}
      start={t("start")}
      exit="/"
      hasSearch
    />
  );
}

function DomainForm({ draft }: { draft: Draft }) {
  const t = useTranslations("Domain");
  const { farm } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveOutline);
  const { corners } = draft;

  return (
    <div className="animate-rise px-5">
      <OutlineHeader draft={draft} title={farm.name} exit="/" />
      <form {...formProps} className="mt-4 space-y-3">
        <input type="hidden" name="corners" value={JSON.stringify(corners)} />
        {fieldErrors.outline && (
          <p role="alert" className="text-alert">
            {t("refused")}
          </p>
        )}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button
          type="submit"
          pending={isPending}
          disabled={findProblem(corners, true) !== null}
          className="disabled:cursor-default disabled:opacity-40"
        >
          {t(isPending ? "saving" : "save")}
        </Button>
      </form>
    </div>
  );
}
