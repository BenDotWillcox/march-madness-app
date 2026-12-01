"use client";

import { type CSSProperties, useState } from "react";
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

function rangePosition(rate: number | null, low: number | null, high: number | null) {
  if (rate == null || low == null || high == null || high <= low) return null;
  return 100 * (rate - low) / (high - low);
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
      const low = benchmark?.min ?? null;
      const high = benchmark?.max ?? null;
      // Keep the caption rows stable when switching units.
      const centeredInBothModes = (["share", "per100"] as const).every(unit => {
        const bounds = medians?.[unit][side][category.key];
        if (!bounds) return true;
        const position = rangePosition(bounds.value, bounds.min, bounds.max);
        return position == null || (position >= 30 && position <= 70);
      });
      return { ...category, side, value, low, median, high, teams: benchmark?.teams ?? 0,
        percentile: benchmark?.percentile ?? null,
        centeredInBothModes,
        fill: rangePosition(value, low, high), tick: rangePosition(median, low, high),
        gap: value != null && median != null ? value - median : null };
    });
    return { side, rows, ppg: team.pointsPerGame };
  });
  const allRows = panels.flatMap(panel => panel.rows);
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
        <span><i aria-hidden="true" />Team value</span>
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
                    <span>{row.label}</span>
                    <span className={styles.percentile}>
                      D1 percentile {row.percentile == null ? "—" : Number(row.percentile.toFixed(1))}
                    </span>
                    <span className={styles.teamValue}>
                      <strong>{reading(row.value, mode)}</strong>
                      {row.gap != null && <span className={styles.gap} title="Difference from the D1 median">
                        {" ("}<span className={styles.srOnly}>Difference from median </span>{gapLabel(row.gap, mode)})
                      </span>}
                    </span>
                  </div>
                  <div className={styles.range} style={{ "--median-x": `${row.tick ?? 50}cqw` } as CSSProperties}>
                    <div className={styles.track} aria-hidden="true" data-unavailable={(row.fill == null && row.tick == null) || undefined}>
                      {row.fill != null && <span className={styles.bar} data-low={row.fill === 0 || undefined} style={{ width: `${row.fill}%` }} />}
                      {row.tick != null && <span className={styles.tick} />}
                    </div>
                    <div className={styles.rowFoot} data-single-line={row.centeredInBothModes || undefined}>
                      <span>D1 low {reading(row.low, mode)}</span>
                      <span className={styles.medianCaption}>D1 median {reading(row.median, mode)}</span>
                      <span>D1 high {reading(row.high, mode)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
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
          Each bar spans the lowest to highest reported Division I rate for that category.
          Gaps show the team value minus the median. In share view, pp means percentage points.</p>
        <p>Percentiles rank reporting teams from lowest to highest, averaging tied ranks. With at least two teams,
          the rank scale runs from 0 to 100. For points allowed, a higher percentile means opponents score more
          in that category {percent ? "as a share of their points" : "per 100 possessions"}.</p>
        <ul>{panels.map(({ side, rows }) => (
          <li key={side}><strong>{side === "offense" ? "Offensive" : "Defensive"} coverage</strong>{" · "}
            {rows.map(row => `${row.label.toLowerCase()} (${row.teams} ${row.teams === 1 ? "team" : "teams"})`).join(", ")}.</li>
        ))}</ul>
      </details>
    </section>
  );
}
