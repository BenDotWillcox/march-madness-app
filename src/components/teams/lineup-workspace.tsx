"use client";

import { useEffect, useRef, useState } from "react";
import type { ScoutingLineup, TeamScouting } from "@/lib/scouting/team-scouting";
import type { LeagueBenchmarks } from "@/lib/scouting/league-benchmarks";
import { teamColorFill } from "@/lib/team-color";
import { LineupCourt, LineupTable } from "./lineup-board";
import { LineupVersatility } from "./lineup-versatility";
import { TeamNameWithLogo } from "./team-name-with-logo";
import styles from "./lineup-workspace.module.css";

export type LineupTeam = { id: string; name: string; teamColor?: string | null };
type Snapshot = Pick<TeamScouting, "lineups" | "lineupsFetchedAt">;
type LineupResponse = Snapshot & { league: LeagueBenchmarks | null; queued: boolean };
type WorkspaceProps = {
  team: LineupTeam; opponent?: LineupTeam; season: number; activeSeason: boolean;
  initial?: Snapshot | null; league?: LeagueBenchmarks | null;
};

function useTeamLineups(teamId: string | undefined, season: number, active: boolean, initial?: Snapshot | null) {
  const [result, setResult] = useState<LineupResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, select] = useState<string | null>(null);
  const initialDate = initial?.lineupsFetchedAt;
  // A team sheet already open during an update can still contain name-only lineups.
  const hasInitialLineups = initial?.lineups?.every((unit) => Array.isArray(unit.players)) === true;

  useEffect(() => {
    if (!active || !teamId ||
      (hasInitialLineups && initialDate && Date.now() - Date.parse(initialDate) < 7 * 86_400_000)) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const response = await fetch(`/api/teams/${encodeURIComponent(teamId!)}/lineups?season=${season}`, {
          method: "POST", cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const next: LineupResponse = await response.json();
        if (controller.signal.aborted) return;
        if (next.lineups?.some((unit) => !Array.isArray(unit.players))) throw new Error();
        setResult(next);
        setFailed(false);
        if (next.queued) timer = setTimeout(refresh, 45_000);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [teamId, season, active, hasInitialLineups, initialDate, attempt]);

  const units = result?.lineups ?? (hasInitialLineups ? initial?.lineups : null);
  const selected = units?.find((unit) => unit.id === selectedId) ?? units?.[0];
  const fetchedAt = result?.lineupsFetchedAt ?? initialDate;
  const status = failed ? "Couldn’t refresh lineups." : result?.queued ? "Lineup refresh queued." :
    units?.length === 0 ? "No five-player lineups recorded." :
    units == null ? (active && !result ? "Checking lineup data…" : "Lineup data is unavailable for this season.") : "";
  return { units, selected, select, fetchedAt, status, failed, retry: () => setAttempt((value) => value + 1), league: result?.league };
}

function LineupShortcuts({ units, selected, select }: {
  units: ScoutingLineup[]; selected: ScoutingLineup; select: (id: string) => void;
}) {
  const best = units.reduce<ScoutingLineup | undefined>((leader, unit) => {
    if ((unit.possessions ?? 0) < 50 || unit.netRating == null) return leader;
    return !leader || unit.netRating > leader.netRating! ? unit : leader;
  }, undefined);
  return <div className={styles.shortcuts}>
    <button type="button" onClick={() => select(units[0].id)} aria-pressed={selected.id === units[0].id}>
      Most used <b>{units[0].minutes.toFixed(1)} min</b>
    </button>
    {best && <button type="button" onClick={() => select(best.id)} aria-pressed={selected.id === best.id}
      title="Highest net rating among lineups with at least 50 offensive possessions">
      Best net rating <b>{best.netRating! > 0 ? "+" : ""}{best.netRating!.toFixed(1)}</b>
    </button>}
  </div>;
}

export function LineupWorkspace({ team, opponent, season, activeSeason, initial, league }: WorkspaceProps) {
  const courtRef = useRef<HTMLElement>(null);
  const home = useTeamLineups(team.id, season, activeSeason, initial);
  const away = useTeamLineups(opponent?.id, season, activeSeason);
  const [side, setSide] = useState<"home" | "away">("home");
  const [minimumPossessions, setMinimumPossessions] = useState<number | "">(0);
  const sides = opponent ? [{ team, state: home }, { team: opponent, state: away }] : [{ team, state: home }];
  const shown = side === "away" && opponent ? sides[1] : sides[0];
  const board = sides.flatMap(({ team: t, state }) => state.selected ? [{
    teamId: t.id, teamName: t.name, color: t.teamColor, lineup: state.selected,
  }] : []);
  const baseline = league ?? home.league ?? away.league ?? null;
  const date = shown.state.fetchedAt ? new Date(shown.state.fetchedAt).toLocaleDateString("en-US", {
    month: "short", day: "numeric", timeZone: "America/Chicago",
  }) : null;

  return <section className={styles.workspace} aria-label={opponent ? "Lineup matchup" : "Five-player lineups"}>
    <div className={styles.lineups} data-with-court={board.length > 0 || undefined}>
      {board.length > 0 && <LineupCourt teams={board} courtRef={courtRef} />}
      <div className={styles.details}>
        {sides.map(({ team: t, state }) => state.status && (
          <p className={styles.status} key={t.id} role="status">
            {opponent && <strong>{t.name} · </strong>}{state.status}
            {state.failed && <button type="button" onClick={state.retry}>Retry</button>}
          </p>
        ))}
        {opponent && <div className={styles.teamSwitch} role="group" aria-label="Choose a team’s lineup table">
          {sides.map(({ team: t }, index) => {
            const selected = t.id === shown.team.id;
            return <button type="button" key={t.id} aria-label={t.name} aria-pressed={selected}
              style={selected ? teamColorFill(t.teamColor) : undefined}
              onClick={() => setSide(index === 0 ? "home" : "away")}>
              <TeamNameWithLogo teamName={t.name} className={styles.teamLabel} logoSize={28} />
            </button>;
          })}
        </div>}
        {shown.state.units?.length && shown.state.selected ? <>
          <div className={styles.tableHeader}>
            <p>{shown.state.units.length} recorded lineups{date && ` · Updated ${date}`}</p>
            <LineupShortcuts units={shown.state.units} selected={shown.state.selected} select={shown.state.select} />
          </div>
          <LineupTable key={shown.team.id} units={shown.state.units} selectedId={shown.state.selected.id}
            minimumPossessions={minimumPossessions} onMinimumChange={setMinimumPossessions}
            onViewCourt={() => {
              courtRef.current?.focus({ preventScroll: true });
              courtRef.current?.scrollIntoView({ block: "start" });
            }}
            onSelect={shown.state.select} teamName={opponent ? shown.team.name : undefined} />
        </> : null}
      </div>
    </div>
    {(shown.state.units != null || baseline) && <LineupVersatility key={shown.team.id}
      units={shown.state.units ?? []} league={baseline} onSelect={shown.state.select} />}
  </section>;
}
