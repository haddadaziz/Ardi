import { useTranslations } from "next-intl";

const roles = ["MANAGER", "TECHNICIAN"] as const;

/** The landscape behind follows this choice, see globals.css. */
export function RoleField() {
  const t = useTranslations("Auth");

  return (
    <fieldset className="relative">
      <legend className="mb-1 font-semibold">{t("role")}</legend>
      <div className="grid grid-cols-2 gap-3">
        {roles.map((role) => (
          <label
            key={role}
            className="flex h-control cursor-pointer items-center justify-center rounded-2xl border border-field bg-surface font-semibold text-muted transition duration-200 hover:border-muted active:scale-[0.98] has-checked:border-lime has-checked:bg-lime/10 has-checked:text-ink has-focus-visible:ring-3 has-focus-visible:ring-lime/20"
          >
            <input
              type="radio"
              name="role"
              value={role}
              defaultChecked={role === "MANAGER"}
              className="sr-only"
            />
            {t(`roles.${role}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
