"use client";

import { useId } from "react";
import type { ScoutingLineup } from "@/lib/scouting/team-scouting";
import {
  lineupExtremes, versatilityDomain, type LeagueBenchmarks, type VersatilityMetric,
} from "@/lib/scouting/league-benchmarks";
import styles from "./lineup-versatility.module.css";

const METRICS = {
  pace: { label: "Pace", unit: "possessions / 40", low: "Slowest", high: "Fastest", spread: "poss. / 40" },
  avgHeightInches: { label: "On-court height", unit: "five-player mean", low: "Shortest", high: "Tallest", spread: "in." },
  threePct: { label: "Three-point shooting", unit: "3P%", low: "Lowest", high: "Highest", spread: "pct. points" },
} as const;

function format(value: number, metric: VersatilityMetric) {
  if (metric === "avgHeightInches") {
    const tenths = Math.round(value * 10);
    return `${Math.floor(tenths / 120)}′ ${Number(((tenths % 120) / 10).toFixed(1))}″`;
  }
  return `${value.toFixed(1)}${metric === "threePct" ? "%" : ""}`;
}

function ProfileRange({ metric, low, high, benchmark }: {
  metric: VersatilityMetric; low?: number; high?: number; benchmark: number | null;
}) {
  const values = [low, high, benchmark].filter((n): n is number => n != null);
  if (!values.length) return <div className={styles.noChart}>Awaiting data</div>;
  const [start, end] = versatilityDomain(metric, values);
  const x = (value: number) => 100 * (value - start) / (end - start);
  return (
    <div className={styles.plot} aria-hidden="true">
      <div className={styles.rail}>
        {low != null && high != null && <span className={styles.band} style={{ left: `${x(low)}%`, width: `${x(high) - x(low)}%` }} />}
        {low != null && <span className={styles.point} style={{ left: `${x(low)}%` }} />}
        {high != null && high !== low && <span className={styles.point} style={{ left: `${x(high)}%` }} />}
        {benchmark != null && <span className={styles.leagueTick} style={{ left: `${x(benchmark)}%` }} />}
      </div>
      <div className={styles.ticks}><span>{format(start, metric)}</span><span>{format(end, metric)}</span></div>
    </div>
  );
}

type Props = {
  units: ScoutingLineup[];
  league: LeagueBenchmarks | null;
  onSelect?: (id: string) => void;
};

function ProfileCard({ units, league, onSelect, metric }: Props & { metric: VersatilityMetric }) {
  const { count, low, high } = lineupExtremes(units, metric);
  const lower = low?.[metric] ?? undefined;
  const upper = high?.[metric] ?? undefined;
  const benchmark = league?.[metric]?.value ?? null;
  const style = METRICS[metric];
  const tied = count > 1 && lower === upper;
  const entries: { title: string; lineup: ScoutingLineup }[] = [];
  if (low && high) {
    if (count === 1) entries.push({ title: "Qualifying lineup", lineup: low });
    else if (tied) entries.push({ title: "Tied lineups · most used", lineup: low });
    else entries.push({ title: style.low, lineup: low }, { title: style.high, lineup: high });
  }
  return (
    <section className={styles.profile} aria-label={style.label}>
      <h5>{style.label}</h5><p className={styles.unit}>{style.unit}</p>
      <div className={styles.benchmark}><span>League average</span><strong>{benchmark == null ? "Unavailable" : format(benchmark, metric)}</strong></div>
      <ProfileRange metric={metric} low={lower} high={upper} benchmark={benchmark} />
      <dl className={styles.extremes}>
        {entries.map(({ title, lineup }) => (
          <div key={title}><dt>{title}</dt><dd>{format(lineup[metric]!, metric)}</dd></div>
        ))}
      </dl>
      <p className={styles.spread}>
        {count > 1 && lower != null && upper != null
          ? `${(upper - lower).toFixed(1)} ${style.spread} range · ${count} lineups`
          : count === 1 ? "Range needs a second qualifying lineup." : "No qualifying lineups yet."}
      </p>
      {entries.length > 0 && (
        <details className={styles.details}><summary>{entries.length === 1 ? "See lineup" : "See lineups"}</summary>
          {entries.map(({ title, lineup }) => (
            <div key={title} className={styles.names}><b>{title}</b>
              {onSelect ? <button type="button" onClick={() => onSelect(lineup.id)} title="Show on court">{lineup.names.join(" · ")}</button> :
                <p>{lineup.names.join(" · ")}</p>}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

export function LineupVersatility({ units, league, onSelect }: Props) {
  const heading = useId();
  return (
    <section className={styles.section} aria-labelledby={heading}>
      <header className={styles.header}>
        <div><h4 id={heading}>Lineup versatility</h4><p>Season lineups with at least 50 offensive possessions.</p></div>
        <div className={styles.legend} aria-hidden="true"><span><i className={styles.rangeKey} />Lineup range</span><span><i className={styles.leagueKey} />League average</span></div>
      </header>
      <div className={styles.cards}>
        {(Object.keys(METRICS) as VersatilityMetric[]).map((metric) => (
          <ProfileCard key={metric} metric={metric} units={units} league={league} onSelect={onSelect} />
        ))}
      </div>
      <details className={styles.method}><summary>Samples and league averages</summary>
        <ul>
          <li>League pace weights each Division I team’s season pace by games played.{league && ` Includes ${league.pace.teams} of ${league.teams} teams.`}</li>
          <li>Lineup height requires all five listed heights. The league average weights each known height by minutes played.{league && ` Includes ${league.avgHeightInches.teams} of ${league.teams} teams${league.heightMinutesPct == null ? "." : ` and ${league.heightMinutesPct.toFixed(1)}% of recorded player minutes.`}`}</li>
          <li>Lineup 3P% requires 10 three-point attempts. The league percentage uses total makes and attempts.{league && ` Includes ${league.threePct.teams} of ${league.teams} teams.`}</li>
        </ul>
      </details>
    </section>
  );
}
