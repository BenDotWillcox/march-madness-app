"use client";

import { useState } from "react";
import type { ScoringMedians } from "@/lib/scouting/scoring-mix";
import type { ScoringProfile } from "@/lib/scouting/team-scouting";
import styles from "./scoring-panel.module.css";

const categories = [
  { key: "inPaint", label: "In the paint", phrase: "in the paint" },
  { key: "fastBreak", label: "Fast break", phrase: "on fast breaks" },
  { key: "offTurnovers", label: "Off turnovers", phrase: "off turnovers" },
] as const;
const sides = ["offense", "defense"] as const;
const modes = { share: "Share of points", per100: "Per 100 possessions" } as const;
type Mode = keyof typeof modes;

function reading(value: number | null, mode: Mode) {
  return value == null ? "—" : `${value.toFixed(1)}${mode === "share" ? "%" : ""}`;
}

function gapLabel(gap: number | null, mode: Mode) {
  if (gap == null) return "—";
  const value = Number(gap.toFixed(1));
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(1)} ${mode === "share" ? "pp" : "pts/100"}`;
}

export function ScoringPanel({ teamName, profile, medians }: {
  teamName: string;
  profile: ScoringProfile | null | undefined;
  medians: ScoringMedians | null;
}) {
  const [mode, setMode] = useState<Mode>("share");
  if (!profile || profile.games < 1) {
    return <p className={styles.empty}>Scoring breakdowns are unavailable for this team and season.</p>;
  }

  const panels = sides.map(side => {
    const team = profile[side];
    const rows = categories.map(category => {
      const value = team[mode === "share" ? "shares" : "per100"][category.key];
      const benchmark = medians?.[mode][side][category.key];
      const median = benchmark?.value ?? null;
      return { ...category, side, value, median, teams: benchmark?.teams ?? 0,
        gap: value != null && median != null ? value - median : null };
    });
    return { side, rows, ppg: team.pointsPerGame };
  });
  const allRows = panels.flatMap(panel => panel.rows);
  const axisMax = mode === "share" ? 100 : Math.max(100, ...allRows.map(row =>
    Math.ceil(Math.max(row.value ?? 0, row.median ?? 0) / 25) * 25));
  const measured = allRows.filter(row => row.gap != null && row.teams > 1);
  const largest = measured.reduce<(typeof measured)[number] | undefined>((best, row) =>
    !best || Math.abs(row.gap!) > Math.abs(best.gap!) ? row : best, undefined);
  const gap = largest?.gap;
  const showTakeaway = measured.length > 1 && gap != null && Math.abs(gap) >= 0.05;
  const percent = mode === "share";

  return (
    <section className={styles.panel} aria-label="How they score">
      <header className={styles.heading}>
        <div>
          <h3>How they score</h3>
          <p>{profile.games} {profile.games === 1 ? "game" : "games"}
            {profile.pace != null && <> · {profile.pace.toFixed(1)} possessions per 40 minutes</>}
          </p>
        </div>
        <div className={styles.controls} role="group" aria-label="Scoring comparison units">
          {(["share", "per100"] as const).map(key => (
            <button type="button" key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>{modes[key]}</button>
          ))}
        </div>
      </header>
      <div className={styles.legend}>
        <span><i aria-hidden="true" />{percent ? "Share of total points" : "Points per 100 possessions"}</span>
        <span><i className={styles.legendMedian} aria-hidden="true" />Division I median</span>
      </div>
      <div className={styles.charts}>
        {panels.map(({ side, rows, ppg }) => (
          <section key={side} className={styles.chart} data-side={side}>
            <header className={styles.chartHeading}>
              <h4>{side === "offense" ? "Points scored" : "Points allowed"}</h4>
              {ppg != null && <span>{ppg.toFixed(1)} per game</span>}
            </header>
            <ul>
              {rows.map(row => (
                <li key={row.key}>
                  <div className={styles.rowTitle}>
                    <span>{row.label}</span><strong>{reading(row.value, mode)}</strong>
                  </div>
                  <div className={styles.track} aria-hidden="true">
                    {row.value != null && <span className={styles.bar} style={{ width: `${row.value / axisMax * 100}%` }} />}
                    {row.median != null && <span className={styles.tick} style={{ left: `${row.median / axisMax * 100}%` }} />}
                  </div>
                  <div className={styles.rowFoot}>
                    <span>D1 median {reading(row.median, mode)}</span>
                    <span><span className={styles.srOnly}>Difference from median </span>{gapLabel(row.gap, mode)}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className={styles.axis} aria-hidden="true">
              {[0, axisMax / 2, axisMax].map(tick => <span key={tick}>{tick}{percent ? "%" : ""}</span>)}
            </div>
          </section>
        ))}
      </div>
      {showTakeaway && largest && gap != null && (
        <p className={styles.takeaway}>
          <strong>Largest gap</strong>{" "}
          {largest.side === "offense" ? `${teamName} scores` : `Against ${teamName}, opponents score`}
          {" "}{reading(largest.value, mode)} {percent ? "of their points" : "points per 100 possessions"} {largest.phrase},
          {" "}{Math.abs(gap).toFixed(1)} {percent ? "percentage points" : "points per 100"} {gap > 0 ? "above" : "below"}
          {" "}the D1 {largest.side === "offense" ? "offensive" : "defensive"} median.
        </p>
      )}
      <p className={styles.note}>A fast-break layup after a steal can count in all three categories.</p>
      <details className={styles.details}>
        <summary>How the comparison works</summary>
        <p>Share divides each category by all team points scored or allowed. Per 100 possessions puts teams on the same pace.
          Each team reporting that category counts once toward its season’s Division I median.
          Gaps show the team value minus the median. In share view, pp means percentage points.</p>
        <ul>{panels.map(({ side, rows }) => (
          <li key={side}><strong>{side === "offense" ? "Offensive" : "Defensive"} median coverage</strong>{" · "}
            {rows.map(row => `${row.label.toLowerCase()} (${row.teams} ${row.teams === 1 ? "team" : "teams"})`).join(", ")}.</li>
        ))}</ul>
      </details>
    </section>
  );
}
