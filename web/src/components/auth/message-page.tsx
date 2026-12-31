import type { ReactNode } from "react";
import { DefaultCaption } from "@/components/default-caption";
import { PageHeading } from "@/components/page-heading";
import { PortalView } from "@/components/portal-view";

type MessagePageProps = {
  title: string;
  subtitle: string;
  /** Under the content, such as a link to the login page. */
  footer?: ReactNode;
  children?: ReactNode;
};

/** The pages opened from an e-mail, or that send one. */
export function MessagePage(props: MessagePageProps) {
  return (
    <PortalView caption={<DefaultCaption />}>
      <div className="flex grow animate-rise flex-col gap-gap">
        <div className="lg:my-auto">
          <PageHeading title={props.title} subtitle={props.subtitle} />
          {props.children}
        </div>
        {props.footer}
      </div>
    </PortalView>
  );
}
