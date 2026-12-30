import { useTranslations } from "next-intl";
import { connection } from "next/server";
import { getApiStatus, type ServiceState } from "@/lib/api-status";

type DisplayedState = ServiceState | "checking";

const dotColors: Record<DisplayedState, string> = {
  up: "bg-lime",
  down: "bg-alert",
  unknown: "bg-muted",
  checking: "bg-muted motion-safe:animate-pulse",
};

export async function ServiceList() {
  await connection();
  const { api, database } = await getApiStatus();
  return <Services api={api} database={database} />;
}

export function ServiceListPending() {
  return <Services api="checking" database="checking" />;
}

function Services(props: { api: DisplayedState; database: DisplayedState }) {
  const t = useTranslations("Home");
  const services = [
    { name: t("web"), state: "up" },
    { name: t("api"), state: props.api },
    { name: t("database"), state: props.database },
  ] as const;

  return (
    <dl className="mt-6 divide-y divide-line rounded-2xl border border-line bg-surface">
      {services.map(({ name, state }) => (
        <div
          key={name}
          className="flex min-h-13 items-center justify-between gap-4 px-5"
        >
          <dt>{name}</dt>
          <dd className="flex items-center gap-2.5 font-semibold">
            <span className={`size-2.5 rounded-full ${dotColors[state]}`} />
            {t(state)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
