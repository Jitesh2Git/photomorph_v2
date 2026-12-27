"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

// A date and time as the visitor's own browser writes it. The server doesn't know their
// time zone, so it leaves the text out and the browser fills it in.
const LocalTime = ({ date }: { date: string }) => {
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return (
    <time dateTime={date}>
      {inBrowser &&
        new Date(date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
    </time>
  );
};

export default LocalTime;
