"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { AnimalWithdrawals } from "@/components/animal-health/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import type { HerdDetail } from "@/lib/api";
import { AnimalPhoto } from "./animal-photo";
import { Movements } from "./herd-sheet";
import { Fact, linkStyle, Missing } from "./parts";
import { useShowDay } from "./use-show-day";

export function AnimalSheet({
  herd,
  id,
}: {
  herd: HerdDetail | null;
  id: string;
}) {
  const t = useTranslations("Livestock");
  const showDay = useShowDay();
  const { user } = useFarmMap();
  const animal = herd?.animals.find((animal) => animal.id === id);
  if (!herd || !animal) return <Missing what="animal" />;
  const { tagNumber, name, sex, status, birthDate, motherId } = animal;
  const isManager = user.role === "MANAGER";
  const isActive = status === "ACTIVE";
  const breed = animal.breed ?? herd.breed;
  const page = `/elevage/troupeaux/${herd.id}`;
  const isMotherHere = herd.animals.some(({ id }) => id === motherId);

  return (
    <article key={id} className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={tagNumber}
        subtitle={[name, herd.name].filter(Boolean).join(" · ")}
        exit={page}
        exitLabel={t("backToHerd")}
      />
      {!isActive && (
        <p className="inline-block rounded-xl bg-alert/15 px-3 py-1 text-sm font-semibold text-alert">
          {t(`statuses.${status}`)}
        </p>
      )}
      <AnimalWithdrawals herdId={herd.id} animalId={id} />
      <AnimalPhoto
        // A photo removed takes its question away with it.
        key={animal.photoAt}
        herdId={herd.id}
        animal={animal}
        canRemove={isManager}
      />
      <dl className="divide-y divide-line border-y border-line">
        <Fact label={t("sex")}>{t(`sexes.${sex}`)}</Fact>
        {breed && <Fact label={t("breed")}>{breed}</Fact>}
        {birthDate && <Fact label={t("birth")}>{showDay(birthDate)}</Fact>}
        {motherId && (
          <Fact label={t("mother")}>
            {isMotherHere ? (
              <Link href={`${page}/animaux/${motherId}`} className={linkStyle}>
                {animal.motherTag}
              </Link>
            ) : (
              animal.motherTag
            )}
          </Fact>
        )}
        {animal.nationalId && (
          <Fact label={t("nationalId")}>{animal.nationalId}</Fact>
        )}
        <Fact label={t("health")}>
          <Link href={`${page}/sante?animal=${id}`} className={linkStyle}>
            {t("seeHealth")}
          </Link>
        </Fact>
        {sex === "FEMALE" && (
          <Fact label={t("breeding")}>
            <Link
              href={`${page}/reproduction?animal=${id}`}
              className={linkStyle}
            >
              {t("seeBreeding")}
            </Link>
          </Fact>
        )}
        <Fact label={t("weights")}>
          <Link href={`${page}/pesees?animal=${id}`} className={linkStyle}>
            {t("seeWeights")}
          </Link>
        </Fact>
      </dl>
      <Movements
        herdId={herd.id}
        movements={herd.movements
          .filter(({ animalId }) => animalId === id)
          .map((movement) => ({ ...movement, animalTag: null }))}
        canUndo={isManager}
      />
      <div className={isManager && isActive ? "grid grid-cols-2 gap-3" : ""}>
        {isManager && (
          <Link
            href={`${page}/animaux/${id}/modifier`}
            className={buttonStyle("outline")}
          >
            {t("edit")}
          </Link>
        )}
        {isActive && (
          <Link
            href={`${page}/mouvement?animal=${id}`}
            className={buttonStyle("primary")}
          >
            {t(isManager ? "leave" : "declareDeath")}
          </Link>
        )}
      </div>
    </article>
  );
}
