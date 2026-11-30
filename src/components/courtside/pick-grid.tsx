"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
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

function Team({ team }: { team: BoardTeam | undefined }) {
  const name = team?.name ?? "Unknown team";
  return (
    <div className={styles.team}>
      <TeamMark team={team} />
      <span className={styles.teamName} data-team-name={name} data-long={name.length > 18 || undefined}>{name}</span>
    </div>
  );
}

// All row sizes from one to four divide into twelve grid tracks. Distribute
// the remainder among the first rows so the final row fills the board too.
function rowWidths(total: number) {
  if (!total) return [];
  const rows = Math.ceil(total / Math.ceil(Math.sqrt(total)));
  return Array.from({ length: rows }, (_, index) =>
    Math.floor(total / rows) + (index < total % rows ? 1 : 0),
  );
}

export function PickGrid({ picks, teams }: { picks: CourtsidePick[]; teams: BoardTeam[] }) {
  const byId = new Map(teams.map((team) => [team.id, team]));
  const rows = rowWidths(picks.length);
  const spans = rows.flatMap((width) => Array<number>(width).fill(12 / width));

  return (
    <ol className={styles.board} aria-label="Courtside picks"
      data-count={picks.length} style={{ "--rows": rows.length } as CSSProperties}>
      {picks.map((pick, index) => {
        const left = byId.get(pick.teamA);
        const right = byId.get(pick.teamB);
        return (
          <li className={styles.tile} key={pick.id} data-pick-id={pick.id}
            style={{
              "--span": spans[index],
              "--home": left?.color || "#566358",
              "--away": right?.color || "#566358",
            } as CSSProperties}>
            <div className={styles.surface}>
              <div className={styles.matchup}>
                <Team team={left} />
                <span className={styles.versus}>vs</span>
                <Team team={right} />
              </div>
              <div className={styles.ticket}>
                <div className={styles.selection}>
                  <span className={styles.label}>Pick</span>
                  <strong className={styles.pick} data-pick-text=""
                    data-length={pick.pick.length > 24 ? "long" : pick.pick.length > 14 ? "medium" : undefined}>{pick.pick}</strong>
                </div>
                {pick.bettor && (
                  <span className={styles.bettor} data-bettor="" data-long={pick.bettor.length > 14 || undefined}>
                    <span className={styles.label}>Picked by</span>{pick.bettor}
                  </span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
