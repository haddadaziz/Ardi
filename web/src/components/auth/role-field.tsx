import { useTranslations } from "next-intl";

const roles = ["MANAGER", "TECHNICIAN"] as const;

/** The landscape behind follows this choice, see globals.css. */
export function RoleField() {
  const t = useTranslations("Auth");

  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{t("role")}</legend>
      <div className="grid grid-cols-2 gap-3">
        {roles.map((role) => (
          <label
            key={role}
            className="relative flex cursor-pointer flex-col rounded-2xl border border-field bg-surface p-4 transition duration-200 hover:border-muted active:scale-[0.98] has-checked:border-lime has-checked:bg-lime/10 has-focus-visible:ring-3 has-focus-visible:ring-lime/20"
          >
            <input
              type="radio"
              name="role"
              value={role}
              defaultChecked={role === "MANAGER"}
              className="peer sr-only"
            />
            <span className="font-semibold">{t(`roles.${role}`)}</span>
            <span className="mt-0.5 text-sm text-muted">
              {t(`roleHints.${role}`)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
