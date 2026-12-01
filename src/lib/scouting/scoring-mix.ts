export const scoringCategories = ["inPaint", "fastBreak", "offTurnovers"] as const;
export type ScoringCategory = typeof scoringCategories[number];
export type ScoringMeasure = "share" | "per100";
export type ScoringPoints = Partial<Record<ScoringCategory | "total", number | null>>;
type CategoryValues = Record<ScoringCategory, number | null>;
export type ScoringRates = { shares: CategoryValues; per100: CategoryValues };
type Sides<T> = { offense: T; defense: T };
type CategoryBenchmark = {
  value: number | null; min: number | null; max: number | null; teams: number; percentile: number | null;
};
export type ScoringMedians = Record<ScoringMeasure, Sides<Record<ScoringCategory, CategoryBenchmark>>>;

function summarizeCategory(peers: (number | null)[], current: number | null): CategoryBenchmark {
  const values = [...peers, current].filter((value): value is number => value !== null).sort((a, b) => a - b);
  const teams = values.length;
  if (teams === 0) return { value: null, min: null, max: null, teams, percentile: null };
  const middle = Math.floor(teams / 2);
  const value = teams % 2 === 1 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  // Tied teams share the midpoint of their positions on the 0–100 percentile scale.
  const percentile = current !== null && teams > 1
    ? 100 * (values.indexOf(current) + values.lastIndexOf(current)) / (2 * (teams - 1))
    : null;
  return { value, min: values[0], max: values[teams - 1], teams, percentile };
}

export function teamScoringBenchmarks(
  cohort: (Sides<ScoringRates> & { teamId: string })[], teamId: string, profile: Sides<ScoringRates>,
): ScoringMedians {
  // The sheet can refresh before the cached cohort. Include its current rates exactly once.
  const peers = cohort.filter(row => row.teamId !== teamId);
  function sideMedians(side: keyof Sides<ScoringRates>, measure: keyof ScoringRates) {
    const metric = (category: ScoringCategory) => summarizeCategory(
      peers.map(row => row[side][measure][category]), profile[side][measure][category],
    );
    return { inPaint: metric("inPaint"), fastBreak: metric("fastBreak"), offTurnovers: metric("offTurnovers") };
  }
  return {
    share: { offense: sideMedians("offense", "shares"), defense: sideMedians("defense", "shares") },
    per100: { offense: sideMedians("offense", "per100"), defense: sideMedians("defense", "per100") },
  };
}
