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
  const { cbbdStats, cbbdRatings, ...sheet } = team;
  const stats = cbbdStats?.season === season ? cbbdStats : undefined;

  return {
    ...sheet,
    ...(cbbdRatings?.season === season && { cbbdRatings }),
    ...(stats && {
      record: stats.record,
      predictiveMetrics: { ...sheet.predictiveMetrics, ...stats.metrics },
    }),
  };
}
