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

export function CommitteeSourceNote({ team, opponent, info = team?.committeeSource, directory = false }: {
  team?: Team | null; opponent?: Team | null; info?: CommitteeSourceInfo; directory?: boolean;
}) {
  if (!info) return <p className="text-xs text-muted-foreground">No committee workbook is available for this season.</p>;
  const date = info.ncaaGamesThrough ?? info.ncaaAsOf;
  const netDate = date ? dateFormat.format(new Date(date)) : undefined;
  const through = info.gamesThrough && dateFormat.format(new Date(info.gamesThrough));
  const checked = dateFormat.format(new Date(info.checkedAt));
  const combinedCount = info.matched - info.conferenceCount;
  const conferenceTeams = [team, opponent].filter(t => t?.committeeSource?.fromConference).map(t => t?.name);
  const showCombined = !team || !info.fromConference || (opponent && !opponent.committeeSource?.fromConference);
  return (
    <details className="text-xs leading-relaxed text-muted-foreground">
      <summary className="w-fit cursor-pointer">
        {info.checkOverdue && <strong className="text-amber-900">Refresh overdue · Last checked {checked} · </strong>}
        {showCombined && (through ? `Combined Analytics · Games through ${through}`
          : `${info.source === "seed" ? "Saved workbook" : "Workbook checked"} ${checked}`)}
        {!team && info.conferenceCount > 0 && ` (${combinedCount} teams) · ${directory ? "† " : ""}${info.conferenceCount} teams from undated conference tabs`}
        {conferenceTeams.length > 0 && `${showCombined ? " · " : ""}${conferenceTeams.join(" and ")} · Undated conference rankings`}
        {showCombined && info.netDifferences > 0 && ` · ${info.netDifferences} NET differences`}
      </summary>
      <p className="mt-1">
        <a className="underline underline-offset-2" href={info.sourceUrl} target="_blank" rel="noreferrer">Combined Analytics</a>
        {" covers "}{combinedCount} of {info.rosterSize} teams{through && ` through ${through}`}.
        {" "}Workbook {info.source === "seed" ? "saved" : "checked"} {checked}.
        {info.firstSeenAt.slice(0, 10) !== info.checkedAt.slice(0, 10) && ` Workbook values first seen ${dateFormat.format(new Date(info.firstSeenAt))}.`}
        {info.netCompared > 0 && ` NET matches the NCAA report for ${info.netCompared - info.netDifferences} of ${info.netCompared} compared teams${netDate ? ` (${info.ncaaGamesThrough ? "games through " : ""}${netDate})` : ""}.`}
      </p>
      {info.conferenceCount > 0 && <p className="mt-1">
        {directory && "† "}For the other {info.conferenceCount} teams, KenPom, BPI, SOR and KPI come from undated conference tabs and may be older.
        {" "}The app uses NCAA ranks for NET and WAB, takes T-Rank directly from Torvik and recalculates the averages.
      </p>}
    </details>
  );
}
