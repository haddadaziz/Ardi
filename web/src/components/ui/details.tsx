import { Fragment } from "react";

/** The details of a row, that goes to a new line between two of them. */
export function Details({ parts }: { parts: (string | undefined)[] }) {
  return parts
    .filter((part) => part)
    .map((part, index) => (
      <Fragment key={index}>
        {index > 0 && " · "}
        <span className="inline-block max-w-full wrap-anywhere">{part}</span>
      </Fragment>
    ));
}
