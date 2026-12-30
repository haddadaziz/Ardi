import { useTranslations } from "next-intl";
import { lowerLeaf, stem, upperLeaf } from "@/components/logo";

type PasswordSproutProps = { length: number; minLength: number };

/** The mark of the logo grows with the password, and is complete once it is long enough. */
export function PasswordSprout({ length, minLength }: PasswordSproutProps) {
  const t = useTranslations("Auth");
  const growth = Math.min(length / minLength, 1);
  const missing = Math.max(minLength - length, 0);
  const grow = (isGrown: boolean) => ({ scale: isGrown ? 1 : 0 });

  return (
    <div className="flex items-center gap-2">
      <svg viewBox="0 0 64 64" aria-hidden="true" className="size-5 shrink-0">
        <g className="fill-line">
          <path d={stem} />
          <path d={lowerLeaf} />
          <path d={upperLeaf} />
        </g>
        <path
          d={stem}
          className="origin-[32px_60px] fill-ink transition-[scale] duration-500 ease-out-soft"
          style={{ scale: `1 ${growth}` }}
        />
        <path
          d={lowerLeaf}
          className="origin-[23px_42px] fill-lime transition-[scale] duration-500 ease-out-soft"
          style={grow(growth >= 0.6)}
        />
        <path
          d={upperLeaf}
          className="origin-[33px_17px] fill-lime transition-[scale] duration-500 ease-out-soft"
          style={grow(growth === 1)}
        />
      </svg>
      <p className={missing === 0 ? "text-lime" : undefined}>
        {length === 0
          ? t("passwordRule", { count: minLength })
          : missing > 0
            ? t("passwordMissing", { count: missing })
            : t("passwordReady")}
      </p>
    </div>
  );
}
