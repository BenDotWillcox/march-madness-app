import { committeeMetricGroups, committeeMetricLabels, type CommitteeMetricKey } from "@/lib/committee/groups";
import { formatRank, formatRankedRating, formatRecord } from "@/lib/format";
import { formatWab } from "@/lib/metrics/team-season";
import type { Team } from "@/lib/schema/team";
import { cn } from "@/lib/utils";
import styles from "./committee-metrics.module.css";

const averages = [
  ["average", "Overall", "Average of KPI, SOR, WAB rank, BPI, KenPom and Torvik"],
  ["resumeAverage", "Résumé", "Average of KPI, SOR and WAB rank"],
  ["qualityAverage", "Quality", "Average of BPI, KenPom and Torvik"],
] as const;

function better(value: number | null | undefined, other: number | null | undefined, lowerIsBetter = true) {
  return value != null && other != null && (lowerIsBetter ? value < other : value > other);
}

type Metric = {
  label: string;
  value: (team: Team) => number | null | undefined;
  format: (value: number, team: Team) => string;
  lowerIsBetter: boolean;
  description?: string;
};

type Quad = "q1" | "q2" | "q3" | "q4";
type RankKey = "net" | "kpi" | "bpi" | "sor" | "kenpom" | "torvik" | "wabRank";

function workbookRank(key: RankKey): Metric {
  return {
    label: key === "wabRank" ? "WAB rank" : committeeMetricLabels[key],
    value: team => team.committee?.[key === "wabRank" ? "wab" : key],
    format: formatRank,
    lowerIsBetter: true,
  };
}

const measures: Record<Exclude<CommitteeMetricKey, Quad>, Metric> = {
  net: workbookRank("net"), kpi: workbookRank("kpi"), bpi: workbookRank("bpi"), sor: workbookRank("sor"),
  kenpom: workbookRank("kenpom"), torvik: workbookRank("torvik"), wabRank: workbookRank("wabRank"),
  wab: { label: "WAB", description: "Wins above bubble from the NCAA team sheet", value: team => team.ncaaSheet?.wab, format: formatWab, lowerIsBetter: false },
  adjoe: {
    label: committeeMetricLabels.adjoe, description: "Torvik adjusted offensive efficiency and national rank",
    value: team => team.torvik?.adjoe, format: (value, team) => formatRankedRating(value, team.torvik?.offenseRank), lowerIsBetter: false,
  },
  adjde: {
    label: committeeMetricLabels.adjde, description: "Torvik adjusted defensive efficiency and national rank",
    value: team => team.torvik?.adjde, format: (value, team) => formatRankedRating(value, team.torvik?.defenseRank), lowerIsBetter: true,
  },
};
const rankingMetrics = [measures.net, measures.kpi, measures.bpi, measures.sor, measures.kenpom, measures.torvik, measures.wabRank, measures.wab];
const averageMetrics: Metric[] = averages.map(([key, label, description]) => ({
  label, description, value: team => team.committee?.[key], format: value => value.toFixed(2), lowerIsBetter: true,
}));

function reading(metric: Metric, team: Team, opponent?: Team | null) {
  const value = metric.value(team);
  const wins = opponent && better(value, metric.value(opponent), metric.lowerIsBetter);
  return <span className={cn("tabular-nums", wins && "font-semibold text-emerald-800")}>
    {value == null ? "—" : metric.format(value, team)}
  </span>;
}

function groupedReading(key: CommitteeMetricKey, team: Team, opponent?: Team | null) {
  if (key === "q1" || key === "q2" || key === "q3" || key === "q4") {
    const wins = team.resumeMetrics[`${key}Wins`];
    const losses = team.resumeMetrics[`${key}Losses`];
    return wins == null || losses == null ? "—" : formatRecord(wins, losses);
  }
  return reading(measures[key], team, opponent);
}

export function CommitteeMetrics({ team, opponent, className, compact = false, part = "all" }: {
  team: Team; opponent?: Team | null; className?: string; compact?: boolean; part?: "core" | "quads" | "all";
}) {
  const groups = committeeMetricGroups.filter(group => group.id === "quad" ? part !== "core" : part !== "quads");
  return (
    <section className={cn(styles.panel, compact && styles.compact, className)} aria-label="Committee metrics">
      <div className={styles.groups}>
        {groups.map(group => (
          <div className={styles.group} data-group={group.id} key={group.id}>
            <h5 className={styles.heading}>{group.label}</h5>
            <dl className={styles.readings}>
              {group.keys.map(key => <div key={key}>
                <dt>{committeeMetricLabels[key]}</dt>
                <dd>{groupedReading(key, team, opponent)}</dd>
              </div>)}
            </dl>
          </div>
        ))}
      </div>
      {part !== "core" && <details className={styles.averages}>
        <summary>Workbook averages</summary>
        <dl className={styles.readings}>
          {averageMetrics.map(metric => <div key={metric.label}>
            <dt title={metric.description}>{metric.label}</dt>
            <dd>{reading(metric, team, opponent)}</dd>
          </div>)}
        </dl>
      </details>}
    </section>
  );
}

export function CommitteeComparison({ teamA, teamB }: { teamA: Team; teamB: Team }) {
  return (
    <section className="rounded-lg border bg-card p-3">
      <table className="w-full table-fixed text-sm">
        <caption className="pb-2 text-left text-base font-semibold">Committee metrics</caption>
        <thead>
          <tr className="border-b text-left">
            <th scope="col" className="w-2/5 pb-1">Metric</th>
            <th scope="col" className="pb-1 text-right">{teamA.name}</th>
            <th scope="col" className="pb-1 text-right">{teamB.name}</th>
          </tr>
        </thead>
        {[{ name: "Rankings", metrics: rankingMetrics }, { name: "Workbook averages", metrics: averageMetrics }].map(({ name, metrics }) => (
          <tbody key={name}>
            <tr><th scope="rowgroup" colSpan={3} className="bg-muted px-1 py-1 text-left text-xs">{name}</th></tr>
            {metrics.map(metric => <tr key={metric.label} className="border-b last:border-0">
              <th scope="row" title={metric.description} className="py-1 text-left font-normal">{metric.label}</th>
              <td className="text-right">{reading(metric, teamA, teamB)}</td>
              <td className="text-right">{reading(metric, teamB, teamA)}</td>
            </tr>)}
          </tbody>
        ))}
      </table>
    </section>
  );
}
