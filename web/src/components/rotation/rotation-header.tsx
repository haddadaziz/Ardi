import Link from "next/link";
import { closeStyle, Icon } from "@/components/map/map-controls";
import { PageHeading } from "@/components/page-heading";

export function RotationHeader(props: {
  title: string;
  subtitle: string;
  exit: string;
  exitLabel: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <PageHeading title={props.title} subtitle={props.subtitle} />
      <Link
        href={props.exit}
        aria-label={props.exitLabel}
        title={props.exitLabel}
        className={closeStyle}
      >
        <Icon path="M6 6l12 12M18 6L6 18" />
      </Link>
    </div>
  );
}
