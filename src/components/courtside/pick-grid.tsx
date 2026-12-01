"use client";

import Image from "next/image";
import { ChevronDown } from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { PickView } from "./live-types";
import type { BoardTeam, CourtsidePick } from "./types";
import styles from "./pick-grid.module.css";

function TeamMark({ team }: { team: BoardTeam | undefined }) {
  const [failedSource, setFailedSource] = useState("");
  const name = team?.name ?? "Unknown team";
  if (team?.logo && team.logo !== failedSource) {
    return (
      <Image className={styles.logo} data-team-logo={name} src={team.logo} alt=""
        width={256} height={256} unoptimized loading="eager" draggable={false}
        onError={() => setFailedSource(team.logo)} />
    );
  }

  const initials = name.split(/\s+/).slice(0, 3).map((word) => word[0]).join("");
  return <span className={styles.monogram} data-team-logo={name} aria-hidden="true">{initials}</span>;
}

function Team({ team, score, showScore }: { team: BoardTeam | undefined; score?: number | null; showScore: boolean }) {
  const name = team?.name ?? "Unknown team";
  return (
    <div className={styles.team}>
      <TeamMark team={team} />
      <span className={styles.teamName} data-team-name={name} data-long={name.length > 18 || undefined}>{name}</span>
      {showScore && (
        <strong className={styles.score} data-team-score={name} aria-label={`${name} score: ${score ?? "unavailable"}`}>
          {score ?? "—"}
        </strong>
      )}
    </div>
  );
}

function rowWidths(total: number) {
  if (!total) return [];
  const rows = Math.ceil(total / Math.ceil(Math.sqrt(total)));
  return Array.from({ length: rows }, (_, index) =>
    Math.floor(total / rows) + (index < total % rows ? 1 : 0),
  );
}

function marketLength(text: string) {
  if (text.length > 24) return "long";
  if (text.length > 14) return "medium";
}

export function PickGrid({ picks, teams, views, room }: { picks: CourtsidePick[]; teams: BoardTeam[]; views: Record<string, PickView>; room: boolean }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const compact = !room && picks.length >= 4;
  const byId = new Map(teams.map((team) => [team.id, team]));
  const rows = rowWidths(picks.length);
  const columns = rows[0] ?? 1;
  // A card spans two tracks, so a short row can be inset by half a card plus half a gap.
  const starts = rows.flatMap((count) => Array.from({ length: count },
    (_, index) => 1 + (columns - count) + index * 2));

  return (
    <ol className={styles.board} aria-label="Courtside picks"
      data-compact={compact || undefined} data-count={picks.length}
      style={{ "--rows": rows.length, "--tracks": columns * 2 } as CSSProperties}>
      {picks.map((pick, index) => {
        const left = byId.get(pick.teamA);
        const right = byId.get(pick.teamB);
        const view = views[pick.id];
        const status = view?.status ?? "Untracked";
        const showScore = status === "Live";
        const liveLine = view?.liveLine || "—";
        return (
          <li className={styles.tile} key={pick.id} data-pick-id={pick.id} data-tone={view?.tone ?? "neutral"}
            data-expanded={expandedId === pick.id || undefined}
            style={{
              "--start": starts[index],
              "--home": left?.color || "#566358",
              "--away": right?.color || "#566358",
            } as CSSProperties}>
            <div className={styles.surface}>
              <div className={styles.gameBar}>
                {pick.bettor && <span className={styles.bettor} data-bettor="">By {pick.bettor}</span>}
                <span className={styles.details}>{view?.detail}</span>
                <span className={styles.status} data-game-status={status}>{status}</span>
              </div>
              <div className={styles.matchup}>
                <Team team={left} score={view?.scoreA} showScore={showScore} />
                <span className={styles.versus}>vs</span>
                <Team team={right} score={view?.scoreB} showScore={showScore} />
              </div>
              <div className={styles.ticket}>
                <div className={styles.selection}>
                  <span className={styles.label}>Pick</span>
                  <strong className={styles.pick} data-pick-text="" data-length={marketLength(pick.pick)}>{pick.pick}</strong>
                </div>
                <div className={styles.selection}>
                  <span className={styles.label}>Live line</span>
                  <strong className={styles.pick} data-live-line="" data-length={marketLength(liveLine)}>{liveLine}</strong>
                </div>
                {(view?.comparison || view?.source) && (
                  <div className={styles.marketNote}>
                    <span data-comparison="">{view.comparison}</span>
                    {view.source && <span className={styles.source}>{view.source}</span>}
                  </div>
                )}
              </div>
            </div>
            {compact && (
              <button type="button" className={styles.disclosure} aria-expanded={expandedId === pick.id}
                aria-label={`${expandedId === pick.id ? "Collapse" : "Expand"} ${left?.name ?? "Unknown team"} vs ${right?.name ?? "Unknown team"}, ${pick.pick}`}
                onClick={() => setExpandedId(expandedId === pick.id ? null : pick.id)}>
                <ChevronDown size={17} aria-hidden="true" />
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
