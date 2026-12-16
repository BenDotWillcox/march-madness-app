import "server-only";
import { loadCommitteeSnapshot } from "@/lib/committee/snapshot";
import { withNcaaRanks } from "@/lib/committee/parse";
import { teamRepo } from "@/lib/data/team-repo";
import type { CommitteeSourceInfo, Team } from "@/lib/schema/team";

export async function listTeamsWithCommittee(season: number): Promise<Team[]> {
  const teams = await teamRepo.listTeams(season);
  const snapshot = await loadCommitteeSnapshot(teams, season);
  if (!snapshot) return teams;

  const { byTeamId, checkedAt, modifiedAt, source, sourceUrl } = snapshot;
  const ncaa = teams.find(team => team.ncaaSheet?.season === season)?.ncaaSheet;
  const info: CommitteeSourceInfo = {
    season, source, sourceUrl, modifiedAt, checkedAt,
    checkOverdue: source === "live" && Date.now() - Date.parse(checkedAt) > 36 * 60 * 60 * 1000,
    rosterSize: teams.length, ncaaDifferences: 0,
    ncaaAsOf: ncaa?.asOf, ncaaGamesThrough: ncaa?.gamesThrough,
  };
  return teams.map(team => {
    const ranks = byTeamId[team.id];
    const committee = withNcaaRanks(ranks, team.ncaaSheet, season);
    if (committee !== ranks) info.ncaaDifferences++;
    return { ...team, committee, committeeSource: info };
  });
}
