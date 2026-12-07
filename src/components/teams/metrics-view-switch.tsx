"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import type { CommitteeSourceInfo, Team } from "@/lib/schema/team";

type MetricsView = "committee" | "classic";
const preferenceKey = "march-madness:metrics-view";
let temporaryView: MetricsView = "committee";
let storageAvailable = true;

function readView(): MetricsView {
  if (!storageAvailable) return temporaryView;
  try {
    return window.localStorage.getItem(preferenceKey) === "classic" ? "classic" : "committee";
  } catch {
    return temporaryView;
  }
}

function saveView(view: MetricsView) {
  temporaryView = view;
  try {
    window.localStorage.setItem(preferenceKey, view);
  } catch {
    storageAvailable = false;
  }
  window.dispatchEvent(new Event(preferenceKey));
}

function subscribe(listener: () => void) {
  window.addEventListener(preferenceKey, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(preferenceKey, listener);
    window.removeEventListener("storage", listener);
  };
}

export function useMetricsView() {
  const view = useSyncExternalStore(subscribe, readView, (): MetricsView => "committee");
  return [view, saveView] as const;
}

export function MetricsViewSwitch({ view, onChange }: { view: MetricsView; onChange: (view: MetricsView) => void }) {
  return (
    <div role="group" aria-label="Metrics view" className="inline-flex w-fit items-center rounded-lg border bg-muted p-0.5">
      {(["committee", "classic"] as const).map(option => (
        <button key={option} type="button" aria-pressed={view === option} onClick={() => onChange(option)}
          className={cn("cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2",
            view === option ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
          {option === "committee" ? "Committee" : "Classic"}
        </button>
      ))}
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function CommitteeSourceNote({ team, info = team?.committeeSource }: { team?: Team | null; info?: CommitteeSourceInfo }) {
  if (!info) return <p className="text-xs text-muted-foreground">No committee workbook is available for this season.</p>;
  const date = info.ncaaGamesThrough ?? info.ncaaAsOf;
  const netDate = date ? dateFormat.format(new Date(date)) : undefined;
  return (
    <details className="text-xs leading-relaxed text-muted-foreground">
      <summary className="w-fit cursor-pointer">
        {info.source === "seed" ? "Saved workbook" : "Workbook checked"} {dateFormat.format(new Date(info.checkedAt))}
        {info.firstSeenAt.slice(0, 10) !== info.checkedAt.slice(0, 10) && ` · Values first seen ${dateFormat.format(new Date(info.firstSeenAt))}`}
        {info.netDifferences > 0 && ` · ${info.netDifferences} NET differences`}
      </summary>
      <p className="mt-1">
        <a className="underline underline-offset-2" href={info.sourceUrl} target="_blank" rel="noreferrer">Combined Analytics</a>
        {" · "}{info.matched} of {info.rosterSize} teams. First observed {dateFormat.format(new Date(info.firstSeenAt))}. The workbook does not list a rankings date.
        {info.netCompared > 0 && ` NET matches the NCAA report for ${info.netCompared - info.netDifferences} of ${info.netCompared} teams${netDate ? ` (${info.ncaaGamesThrough ? "games through " : ""}${netDate})` : ""}.`}
      </p>
    </details>
  );
}
