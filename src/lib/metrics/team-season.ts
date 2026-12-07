import type { Team } from "@/lib/schema/team";

export function currentBasketballSeason(date = new Date()) {
  return date.getUTCFullYear() + (date.getUTCMonth() >= 6 ? 1 : 0);
}

export function inDivisionOne(team: Team, season: number): boolean {
  return (team.firstD1Season == null || team.firstD1Season <= season)
    && (team.lastD1Season == null || season <= team.lastD1Season);
}

// The 2026 tournament archive uses the ratings from the original imported sheets.
export function usesImportedRatings(season?: number) {
  return season !== undefined && season < 2027;
}

// Compose only for display. Edit forms and API writes use the original team sheet.
export function teamForSeason(team: Team, season: number): Team {
  const { cbbdStats, cbbdRatings, ncaaSheet, torvik: torvikSnapshot, committee, committeeSource, ...sheet } = team;
  const stats = cbbdStats?.season === season ? cbbdStats : undefined;
  const ncaa = ncaaSheet?.season === season ? ncaaSheet : undefined;
  const seasonal = !usesImportedRatings(season);
  const torvik = torvikSnapshot?.season === season ? torvikSnapshot : undefined;

  return {
    ...sheet,
    ...(committeeSource?.season === season && { committeeSource, ...(committee && { committee }) }),
    ...(ncaa && { ncaaSheet: ncaa }),
    ...(torvik && { torvik }),
    ...(cbbdRatings?.season === season && { cbbdRatings }),
    record: stats?.record ?? sheet.record,
    predictiveMetrics: {
      ...sheet.predictiveMetrics, ...stats?.metrics,
      ...(seasonal && {
        netRanking: ncaa?.netRank ?? null, bartTorvikRank: torvik?.rank ?? null,
        offenseAdj: torvik?.adjoe ?? null, defenseAdj: torvik?.adjde ?? null,
        offRank: torvik?.offenseRank ?? null, defRank: torvik?.defenseRank ?? null,
      }),
    },
    resumeMetrics: seasonal ? {
      ...sheet.resumeMetrics, wab: ncaa?.wabRank ?? null,
      q1Wins: ncaa?.q1Wins, q1Losses: ncaa?.q1Losses,
      q2Wins: ncaa?.q2Wins, q2Losses: ncaa?.q2Losses,
      q3Wins: ncaa?.q3Wins, q3Losses: ncaa?.q3Losses,
      q4Wins: ncaa?.q4Wins, q4Losses: ncaa?.q4Losses,
    } : sheet.resumeMetrics,
  };
}

const reportDate = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

export function ncaaReportLabel(date: string, gamesThrough?: string) {
  if (gamesThrough) return `NCAA games through ${reportDate.format(new Date(gamesThrough + "T00:00:00Z"))}`;
  return `NCAA team sheet · ${reportDate.format(new Date(date + "T00:00:00Z"))}`;
}

export function torvikReportLabel(date: string) {
  return `Bart Torvik · ${reportDate.format(new Date(date + "T00:00:00Z"))}`;
}

export function formatWab(value: number) {
  return (value > 0 ? "+" : "") + value.toFixed(2);
}
