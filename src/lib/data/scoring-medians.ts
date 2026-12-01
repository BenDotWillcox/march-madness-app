import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabaseServerClient } from "./team-repo";
import { scoringRates } from "@/lib/scouting/team-scouting";
import type { ScoringPoints } from "@/lib/scouting/scoring-mix";

type ScoringRow = {
  team_id: string;
  scored: ScoringPoints | null; allowed: ScoringPoints | null;
  possessions: number | null; opponentPossessions: number | null;
};

const cachedScoringCohort = unstable_cache(async (season: number) => {
  const { data, count, error } = await getSupabaseServerClient()
    .from("team_scouting")
    .select("team_id,scored:scoring->teamStats->points,allowed:scoring->opponentStats->points,possessions:scoring->teamStats->possessions,opponentPossessions:scoring->opponentStats->possessions,teams!inner()", { count: "exact" })
    .eq("season", season)
    .gt("scoring->games", 0)
    .or(`and(or(first_d1_season.is.null,first_d1_season.lte.${season}),or(last_d1_season.is.null,last_d1_season.gte.${season}))`, { referencedTable: "teams" })
    .overrideTypes<ScoringRow[], { merge: false }>();
  if (error) throw new Error(error.code);
  if (count !== data.length) throw new Error("Incomplete scoring cohort");
  return data.map(row => ({
    teamId: row.team_id,
    offense: scoringRates(row.scored, row.possessions),
    defense: scoringRates(row.allowed, row.opponentPossessions),
  }));
}, ["scouting-season-scoring-rates"], { revalidate: 3600 });

export async function loadScoringCohort(season: number) {
  try {
    return await cachedScoringCohort(season);
  } catch (error) {
    console.error("Scoring cohort lookup failed", { season, code: error instanceof Error ? error.message : undefined });
    return null;
  }
}
