import type { ScoutingLineup } from "./team-scouting";

export type VersatilityMetric = "pace" | "avgHeightInches" | "threePct";
type Benchmark = { value: number | null; teams: number };
export type LeagueBenchmarks = Record<VersatilityMetric, Benchmark> & {
  teams: number;
  heightMinutesPct: number | null;
};

export function lineupExtremes(units: ScoutingLineup[], metric: VersatilityMetric) {
  const candidates = units.filter((unit) =>
    (unit.possessions ?? 0) >= 50 && unit[metric] != null && Number.isFinite(unit[metric]) &&
    (metric !== "threePct" || (unit.threeAttempts ?? 0) >= 10)
  ).sort((a, b) => a[metric]! - b[metric]! || b.minutes - a.minutes || a.id.localeCompare(b.id));
  const low = candidates[0];
  // Among tied lineups, show the one with the most minutes for either extreme.
  const highest = candidates.at(-1)?.[metric];
  const high = candidates.find((unit) => unit[metric] === highest);
  return { count: candidates.length, low, high };
}

export function versatilityDomain(metric: VersatilityMetric, values: number[]) {
  const step = metric === "avgHeightInches" ? 1 : 5;
  const minimum = Math.min(...values), maximum = Math.max(...values);
  const padding = Math.max((maximum - minimum) * .12, step / 2);
  const start = Math.max(0, Math.floor((minimum - padding) / step) * step);
  const end = Math.ceil((maximum + padding) / step) * step;
  return [start, metric === "threePct" ? Math.min(100, end) : end] as const;
}
