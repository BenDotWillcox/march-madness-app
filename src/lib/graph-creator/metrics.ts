import { formatTorvikMargin, radarMetricGroups, torvikMargin, type RadarMetricKey } from "@/lib/metrics/rating-normalization";
import { formatWab, teamForSeason } from "@/lib/metrics/team-season";
import type { CommitteeEntry } from "@/lib/committee/types";
import type { Team } from "@/lib/schema/team";
import { scoringCategories, type ScoringRates } from "@/lib/scouting/scoring-mix";

export type GraphMetric = {
  key: string;
  label: string;
  group: string;
  unit: "%" | "rank" | "avg rank" | "pts / 100 poss" | "poss / 40 min" | "games" | "wins";
  lowerIsBetter: boolean;
  source: "cbbd" | "torvik" | "ncaa" | "committee";
};

export type GraphTeam = {
  id: string;
  name: string;
  conference: string;
  netRank: number | null;
  ncaaAsOf?: string;
  ncaaGamesThrough?: string;
  torvikAsOf?: string;
  values: Partial<Record<string, number>>;
};

const radarLabels: Record<RadarMetricKey, string> = {
  twoFgPct: "Two-point shooting",
  threeFgPct: "Three-point shooting",
  ftPct: "Free throw shooting",
  eFgPct: "Effective field goal percentage",
  ftRate: "Free throw attempt rate",
  threePRate: "Three-point attempt rate",
  ftRateD: "Opponent free throw attempt rate",
  threePRateD: "Opponent three-point attempt rate",
  eFgPctD: "Opponent effective field goal percentage",
  twoFgPctD: "Opponent two-point shooting",
  threeFgPctD: "Opponent three-point shooting",
  aRateD: "Opponent assist rate",
  orPct: "Offensive rebound rate",
  drPct: "Opponent offensive rebound rate",
  toPct: "Turnover rate",
  toPctD: "Opponent turnover rate",
  aRate: "Assist rate",
};

function metricGroup(
  group: string,
  source: GraphMetric["source"],
  metrics: [key: string, label: string, unit: GraphMetric["unit"], lowerIsBetter?: boolean][],
): GraphMetric[] {
  return metrics.map(([key, label, unit, lowerIsBetter = unit === "rank"]) => ({
    key, label, group, source, unit, lowerIsBetter,
  }));
}

const committeeFields = [
  ["net", "Committee NET rank", "rank"],
  ["kpi", "Committee KPI rank", "rank"],
  ["bpi", "Committee BPI rank", "rank"],
  ["sor", "Committee SOR rank", "rank"],
  ["kenpom", "Committee KenPom rank", "rank"],
  ["torvik", "Committee Torvik rank", "rank"],
  ["wab", "Committee WAB rank", "rank"],
  ["average", "Committee overall average", "avg rank"],
  ["resumeAverage", "Committee résumé average", "avg rank"],
  ["qualityAverage", "Committee quality average", "avg rank"],
] as const satisfies ReadonlyArray<readonly [keyof CommitteeEntry, string, "rank" | "avg rank"]>;

const committeeMetrics = committeeFields.map(([field, label, unit]) => ({
  key: `committee.${field}`, field, label, unit,
  group: "Committee rankings", source: "committee" as const, lowerIsBetter: true,
}));

const scoringNames = { inPaint: "paint", fastBreak: "fast-break", offTurnovers: "off-turnover" };
const scoringMetrics = (["offense", "defense"] as const).flatMap(side =>
  scoringCategories.flatMap(category =>
    (["shares", "per100"] as const).map(measure => {
      const prefix = side === "offense" ? "Team" : "Opponent";
      const rate = measure === "shares" ? "scoring share" : "points per 100";
      return {
        side, category, measure, key: [side, category, measure].join("."),
        label: `${prefix} ${scoringNames[category]} ${rate}`, group: "How they score",
        unit: measure === "shares" ? "%" as const : "pts / 100 poss" as const,
        lowerIsBetter: side === "defense" && measure === "per100",
        source: "cbbd" as const,
      };
    }),
  ),
);

export const graphMetrics: GraphMetric[] = [
  ...metricGroup("Ratings and pace", "cbbd", [
    ["pace", "Pace", "poss / 40 min"],
    ["net", "CBBD adjusted net rating", "pts / 100 poss"],
    ["cbbdRank", "CBBD overall rank", "rank"],
  ]),
  ...metricGroup("Bart Torvik", "torvik", [
    ["torvikRank", "T-Rank", "rank"],
    ["torvikMargin", "Torvik adjusted margin", "pts / 100 poss"],
    ["offense", "Torvik ADJOE", "pts / 100 poss"],
    ["defense", "Torvik ADJDE", "pts / 100 poss", true],
    ["offenseRank", "Torvik ADJOE rank", "rank"],
    ["defenseRank", "Torvik ADJDE rank", "rank"],
  ]),
  ...committeeMetrics,
  ...radarMetricGroups.flatMap(group => group.metrics.map((metric): GraphMetric => ({
    key: metric.key, label: radarLabels[metric.key], group: group.label,
    unit: "%", source: "cbbd", lowerIsBetter: !metric.higherIsBetter,
  }))),
  ...scoringMetrics,
  ...metricGroup("Record", "cbbd", [
    ["wins", "Wins", "games"],
    ["losses", "Losses", "games", true],
    ["winPct", "Win percentage", "%"],
  ]),
  ...metricGroup("NCAA team sheet", "ncaa", [
    ["netRank", "NCAA NET rank", "rank"],
    ["wabRank", "Wins Above Bubble rank", "rank"],
    ["wab", "Wins Above Bubble", "wins"],
    ...([1, 2, 3, 4] as const).flatMap((q): [string, string, "games", boolean][] => [
      [`q${q}Wins`, `Q${q} wins`, "games", false],
      [`q${q}Losses`, `Q${q} losses`, "games", true],
    ]),
  ]),
];

const valueFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function formatGraphValue(metric: GraphMetric, value: number) {
  if (metric.key === "torvikMargin") return formatTorvikMargin(value);
  if (metric.unit === "avg rank") return value.toFixed(2);
  const number = valueFormat.format(value);
  if (metric.unit === "%") return number + "%";
  if (metric.unit === "rank") return "#" + number;
  if (metric.key === "wab") return formatWab(value);
  return number;
}

export function toGraphTeam(team: Team, season: number, scoring?: { offense: ScoringRates; defense: ScoringRates }): GraphTeam {
  const sheet = teamForSeason(team, season);
  const ratings = sheet.cbbdRatings;
  // The base sheet can predate this season. Chart CBBD stats only from the matching snapshot.
  const stats = team.cbbdStats?.season === season ? team.cbbdStats : undefined;
  const games = stats ? stats.record.wins + stats.record.losses : 0;
  const candidates: Record<string, number | null | undefined> = {
    ...stats?.metrics,
    ...stats?.record,
    ...sheet.resumeMetrics,
    net: ratings?.net,
    torvikMargin: torvikMargin(sheet),
    offense: sheet.torvik?.adjoe,
    defense: sheet.torvik?.adjde,
    cbbdRank: ratings?.rank,
    offenseRank: sheet.torvik?.offenseRank,
    defenseRank: sheet.torvik?.defenseRank,
    winPct: stats && games > 0 ? 100 * stats.record.wins / games : null,
    netRank: sheet.predictiveMetrics.netRanking,
    torvikRank: sheet.predictiveMetrics.bartTorvikRank,
    wabRank: sheet.resumeMetrics.wab,
    wab: sheet.ncaaSheet?.wab,
  };
  for (const metric of committeeMetrics) {
    candidates[metric.key] = sheet.committee?.[metric.field];
  }
  if (scoring) {
    for (const metric of scoringMetrics) {
      candidates[metric.key] = scoring[metric.side][metric.measure][metric.category];
    }
  }
  const values: GraphTeam["values"] = {};
  for (const metric of graphMetrics) {
    const value = candidates[metric.key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    if (metric.unit === "rank" && (!Number.isInteger(value) || value < 1)) continue;
    values[metric.key] = value;
  }
  return {
    id: team.id, name: team.name, conference: team.conference,
    netRank: values.netRank ?? null, ncaaAsOf: sheet.ncaaSheet?.asOf,
    ncaaGamesThrough: sheet.ncaaSheet?.gamesThrough, torvikAsOf: sheet.torvik?.asOf, values,
  };
}
