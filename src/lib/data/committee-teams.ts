import "server-only";
import { loadCommitteeSnapshot } from "@/lib/committee/snapshot";
import { teamRepo } from "@/lib/data/team-repo";
import type { CommitteeSourceInfo, Team } from "@/lib/schema/team";

export async function listTeamsWithCommittee(season: number): Promise<Team[]> {
  const teams = await teamRepo.listTeams(season);
  const snapshot = await loadCommitteeSnapshot(teams, season);
  if (!snapshot) return teams;

  const { byTeamId, checkedAt, firstSeenAt, source, sourceUrl } = snapshot;
  const ncaa = teams.find(team => team.ncaaSheet)?.ncaaSheet;
  const info: CommitteeSourceInfo = {
    season, checkedAt, firstSeenAt, source, sourceUrl,
    matched: Object.keys(byTeamId).length, rosterSize: teams.length,
    netCompared: 0, netDifferences: 0,
    ncaaAsOf: ncaa?.asOf, ncaaGamesThrough: ncaa?.gamesThrough,
  };
  for (const team of teams) {
    const workbookRank = byTeamId[team.id]?.net;
    const ncaaRank = team.ncaaSheet?.netRank;
    if (ncaaRank == null || workbookRank == null) continue;
    info.netCompared++;
    if (ncaaRank !== workbookRank) info.netDifferences++;
  }
  return teams.map(team => ({ ...team, committee: byTeamId[team.id], committeeSource: info }));
}
