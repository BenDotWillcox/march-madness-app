import "server-only";
import { getSupabaseServerClient } from "./team-repo";
import { teamScouting, type ScoutingRow } from "@/lib/scouting/team-scouting";

export async function loadTeamScouting(teamId: string, season: number) {
  const { data, error } = await getSupabaseServerClient().from("team_scouting")
    .select("roster,previous_roster_ids,players,recent_games,lineups,lineups_fetched_at,scoring")
    .eq("team_id", teamId).eq("season", season).maybeSingle();
  if (error) {
    console.error("Team scouting lookup failed", { teamId, season, code: error.code });
    return null;
  }
  return data ? teamScouting(data as ScoutingRow) : null;
}
