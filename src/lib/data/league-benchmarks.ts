import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabaseServerClient } from "./team-repo";
import type { LeagueBenchmarks } from "@/lib/scouting/league-benchmarks";

const cachedBenchmarks = unstable_cache(async (season: number) => {
  const { data, error } = await getSupabaseServerClient().rpc("scouting_league_benchmarks", { p_season: season });
  if (error) throw new Error(error.code);
  return data as LeagueBenchmarks | null;
}, ["scouting-league-benchmarks"], { revalidate: 3600 });

export async function loadLeagueBenchmarks(season: number) {
  try {
    return await cachedBenchmarks(season);
  } catch (error) {
    console.error("League benchmark lookup failed", { season, code: error instanceof Error ? error.message : undefined });
    return null;
  }
}
