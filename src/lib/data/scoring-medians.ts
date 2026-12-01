import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabaseServerClient } from "./team-repo";
import { scoringRates } from "@/lib/scouting/team-scouting";
import { medianScoringRates, type ScoringPoints } from "@/lib/scouting/scoring-mix";

type ScoringRow = {
  scored: ScoringPoints | null; allowed: ScoringPoints | null;
  possessions: number | null; opponentPossessions: number | null;
};

const cachedScoringMedians = unstable_cache(async (season: number) => {
  const { data, count, error } = await getSupabaseServerClient()
    .from("team_scouting")
    .select("scored:scoring->teamStats->points,allowed:scoring->opponentStats->points,possessions:scoring->teamStats->possessions,opponentPossessions:scoring->opponentStats->possessions,teams!inner()", { count: "exact" })
    .eq("season", season)
    .gt("scoring->games", 0)
    .or(`and(or(first_d1_season.is.null,first_d1_season.lte.${season}),or(last_d1_season.is.null,last_d1_season.gte.${season}))`, { referencedTable: "teams" })
    .overrideTypes<ScoringRow[], { merge: false }>();
  if (error) throw new Error(error.code);
  if (count !== data.length) throw new Error("Incomplete scoring cohort");
  return medianScoringRates(data.map(row => ({
    offense: scoringRates(row.scored, row.possessions),
    defense: scoringRates(row.allowed, row.opponentPossessions),
  })));
}, ["scouting-scoring-medians-and-highs"], { revalidate: 3600 });

export async function loadScoringMedians(season: number) {
  try {
    return await cachedScoringMedians(season);
  } catch (error) {
    console.error("Scoring median lookup failed", { season, code: error instanceof Error ? error.message : undefined });
    return null;
  }
}
