import { getTranslations } from "next-intl/server";
import { logout } from "@/app/actions";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/session";

/** Shows the account until the dashboard exists. */
export default async function HomePage() {
  const { fullName, email, role } = await requireUser();
  const t = await getTranslations("Home");
  const details = [
    [t("fullName"), fullName],
    [t("email"), email],
    [t("role"), t(`roles.${role}`)],
  ];

  return (
    <div className="animate-rise lg:my-auto">
      <PageHeading
        title={t("greeting", { name: fullName.split(" ")[0] })}
        subtitle={t("subtitle")}
      />
      <dl className="mt-6 divide-y divide-line rounded-2xl border border-line bg-surface">
        {details.map(([label, value]) => (
          <div key={label} className="px-5 py-3">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-semibold wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 text-pretty text-muted">{t(`next.${role}`)}</p>
      <form action={logout} className="mt-6">
        <Button variant="outline">{t("logout")}</Button>
      </form>
    </div>
  );
}
