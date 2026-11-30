import type { Team } from "@/lib/schema/team";

export function currentBasketballSeason(date = new Date()) {
  return date.getUTCFullYear() + (date.getUTCMonth() >= 6 ? 1 : 0);
}

// Compose only for display. Edit forms and API writes use the original team sheet.
export function teamForSeason(team: Team, season: number): Team {
  if (!team.cbbdStats) return team;
  const { cbbdStats: stats, ...sheet } = team;
  if (stats.season !== season) return sheet;

  return {
    ...sheet,
    record: stats.record,
    predictiveMetrics: { ...team.predictiveMetrics, ...stats.metrics },
  };
}
