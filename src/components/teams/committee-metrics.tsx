import { formatRank } from "@/lib/format";
import { formatWab } from "@/lib/metrics/team-season";
import type { Team } from "@/lib/schema/team";
import { cn } from "@/lib/utils";

const ranks = [
  ["net", "NET"], ["kpi", "KPI"], ["bpi", "BPI"], ["sor", "SOR"],
  ["kenpom", "KenPom"], ["torvik", "Torvik"], ["wab", "WAB rank"],
] as const;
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
  format: (value: number) => string;
  lowerIsBetter: boolean;
  description?: string;
};

const rankingMetrics: Metric[] = [
  ...ranks.map(([key, label]) => ({
    label, value: (team: Team) => team.committee?.[key], format: formatRank, lowerIsBetter: true,
  })),
  { label: "WAB", description: "Wins above bubble from the NCAA team sheet", value: team => team.ncaaSheet?.wab, format: formatWab, lowerIsBetter: false },
];
const averageMetrics: Metric[] = averages.map(([key, label, description]) => ({
  label, description, value: team => team.committee?.[key], format: value => value.toFixed(2), lowerIsBetter: true,
}));

function reading(metric: Metric, team: Team, opponent?: Team | null) {
  const value = metric.value(team);
  const wins = opponent && better(value, metric.value(opponent), metric.lowerIsBetter);
  return <span className={cn("tabular-nums", wins && "font-semibold text-emerald-800")}>
    {value == null ? "—" : metric.format(value)}
  </span>;
}

export function CommitteeMetrics({ team, opponent, className, compact = false }: {
  team: Team; opponent?: Team | null; className?: string; compact?: boolean;
}) {
  const compactItem = compact ? "min-[72rem]:flex min-[72rem]:flex-wrap min-[72rem]:items-baseline min-[72rem]:justify-center min-[72rem]:gap-x-1" : undefined;
  return (
    <section className={cn("min-w-0 rounded-md border px-2 py-1.5 text-center", compact && "min-[72rem]:p-1", className)} aria-label="Committee metrics">
      <p className="text-sm font-semibold">Committee rankings</p>
      <dl className={cn("mt-1 grid grid-cols-4 gap-x-1 gap-y-1.5", compact && "min-[72rem]:mt-0 min-[72rem]:gap-y-0")}>
        {rankingMetrics.map(metric => <div key={metric.label} className={compactItem}>
          <dt title={metric.description} className="text-xs text-muted-foreground">{metric.label}</dt>
          <dd className="text-sm font-medium">{reading(metric, team, opponent)}</dd>
        </div>)}
      </dl>
      <p className="mt-1.5 border-t pt-1 text-xs font-semibold">Workbook averages</p>
      <dl className="grid grid-cols-3 gap-1">
        {averageMetrics.map(metric => <div key={metric.label} className={compactItem}>
          <dt title={metric.description} className="text-xs text-muted-foreground">{metric.label}</dt>
          <dd className="text-sm font-medium">{reading(metric, team, opponent)}</dd>
        </div>)}
      </dl>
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
