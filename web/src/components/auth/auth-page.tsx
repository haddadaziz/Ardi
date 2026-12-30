import { useTranslations } from "next-intl";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { AuthForm } from "./auth-form";

const otherPages = { login: "/inscription", register: "/connexion" };

/** Login and sign-up share this layout: only the fields change from one to the other. */
export function AuthPage({ mode }: { mode: keyof typeof otherPages }) {
  const t = useTranslations(`Auth.${mode}`);

  return (
    <div className="flex grow animate-rise flex-col gap-gap">
      <div className="lg:my-auto">
        <PageHeading title={t("title")} subtitle={t("subtitle")} />
        <AuthForm mode={mode} />
      </div>
      <p className="text-muted">
        {t("question")}{" "}
        <Link
          href={otherPages[mode]}
          className="font-semibold whitespace-nowrap text-lime underline-offset-4 hover:underline"
        >
          {t("otherPage")}
        </Link>
      </p>
    </div>
  );
}
