"use client";

import { useTranslations } from "next-intl";
import { type ChangeEvent, useRef, useState, useTransition } from "react";
import { removeAnimalPhoto, saveAnimalPhoto } from "@/app/livestock-actions";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import type { Animal } from "@/lib/api";
import { toSmallJpeg } from "@/lib/small-jpeg";
import { Remove } from "./parts";

type AnimalPhotoProps = {
  herdId: string;
  animal: Animal;
  canRemove: boolean;
};

/** Taken with the phone, or chosen among its pictures. */
export function AnimalPhoto({ herdId, animal, canRemove }: AnimalPhotoProps) {
  const t = useTranslations("AnimalPhoto");
  const { id, tagNumber, photoAt } = animal;
  const picker = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();

  function send({ target }: ChangeEvent<HTMLInputElement>) {
    const file = target.files?.[0];
    // The same file can be chosen again after a failure.
    target.value = "";
    if (!file) return;
    setErrorCode(undefined);
    startTransition(async () => {
      const photo = await toSmallJpeg(file);
      if (!photo) return setErrorCode("PHOTO_UNREADABLE");
      const form = new FormData();
      form.set("photo", photo);
      setErrorCode(await saveAnimalPhoto(herdId, id, form));
    });
  }

  return (
    <div className="space-y-1">
      {photoAt && (
        // Already small, and only for the people of the farm: Next.js has nothing to add.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/photos/${herdId}/${id}?v=${Date.parse(photoAt)}`}
          alt={t("alt", { tag: tagNumber })}
          className="aspect-4/3 w-full rounded-2xl bg-surface object-cover"
        />
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        onChange={send}
        aria-label={t(photoAt ? "change" : "add")}
        hidden
      />
      {photoAt ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <button
            type="button"
            disabled={isPending}
            onClick={() => picker.current?.click()}
            className="min-h-9 max-lg:min-h-11 cursor-pointer text-sm font-semibold text-lime underline-offset-4 hover:underline"
          >
            {t(isPending ? "sending" : "change")}
          </button>
          {canRemove && (
            <Remove
              isSmall
              label={t("remove")}
              question={t("removeQuestion")}
              action={() => removeAnimalPhoto(herdId, id)}
            />
          )}
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          pending={isPending}
          onClick={() => picker.current?.click()}
        >
          {t(isPending ? "sending" : "add")}
        </Button>
      )}
      <FormAlert code={isPending ? undefined : errorCode} />
    </div>
  );
}
