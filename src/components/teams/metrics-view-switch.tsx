"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import type { CommitteeSourceInfo, Team } from "@/lib/schema/team";

type MetricsView = "committee" | "classic";
// Start existing browsers on Classic once, then remember any new choice.
const preferenceKey = "march-madness:metrics-view:v2";
const defaultView: MetricsView = "classic";
let temporaryView: MetricsView = defaultView;
let storageAvailable = true;

function readView(): MetricsView {
  if (!storageAvailable) return temporaryView;
  try {
    const saved = window.localStorage.getItem(preferenceKey);
    return saved === "committee" || saved === "classic" ? saved : defaultView;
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
  const view = useSyncExternalStore(subscribe, readView, () => defaultView);
  return [view, saveView] as const;
}

export function MetricsViewSwitch({ view, onChange }: { view: MetricsView; onChange: (view: MetricsView) => void }) {
  return (
    <div role="group" aria-label="Metrics view" className="inline-flex w-fit items-center rounded-lg border bg-muted p-0.5">
      {(["classic", "committee"] as const).map(option => (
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
  if (!info) return <p className="text-xs text-muted-foreground">Committee rankings are unavailable for this season.</p>;
  const date = info.ncaaGamesThrough ?? info.ncaaAsOf;
  const ncaaDate = date ? dateFormat.format(new Date(date)) : undefined;
  const published = dateFormat.format(new Date(info.modifiedAt));
  const checked = dateFormat.format(new Date(info.checkedAt));
  return (
    <details className="text-xs leading-relaxed text-muted-foreground">
      <summary className="w-fit cursor-pointer">
        {info.checkOverdue && <strong className="text-amber-900">Refresh overdue · Last checked {checked} · </strong>}
        {info.source === "seed" ? "Saved Torvik team sheets" : "Torvik team sheets"} · {published}
        {ncaaDate ? ` · NCAA ${info.ncaaGamesThrough ? "games through" : "report"} ${ncaaDate}` : " · Awaiting NCAA report"}
      </summary>
      <p className="mt-1">
        <a className="underline underline-offset-2" href={info.sourceUrl} target="_blank" rel="noreferrer">Bart Torvik’s team sheets</a>
        {" "}cover all {info.rosterSize} teams. {info.source === "seed" ? "Using a saved copy from" : "Last checked"} {checked}.
        {" "}Torvik’s season file supplies AdjOE and AdjDE.
      </p>
      <p className="mt-1">
        The <a className="underline underline-offset-2" href="https://www.ncaa.com/rankings/basketball-men/d1/ncaa-mens-basketball-wab-ranking" target="_blank" rel="noreferrer">NCAA</a>
        {" "}supplies signed WAB and quad records.
        {info.ncaaDifferences > 0 && ` The reports differ for ${info.ncaaDifferences} ${info.ncaaDifferences === 1 ? "team" : "teams"}. NET and WAB rank follow the NCAA report so they stay aligned with the records and WAB values.`}
      </p>
    </details>
  );
}
