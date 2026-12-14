import "server-only";
import { loadCommitteeSnapshot } from "@/lib/committee/snapshot";
import { withSeasonRanks } from "@/lib/committee/parse";
import { teamRepo } from "@/lib/data/team-repo";
import type { CommitteeSourceInfo, Team } from "@/lib/schema/team";

export async function listTeamsWithCommittee(season: number): Promise<Team[]> {
  const teams = await teamRepo.listTeams(season);
  const snapshot = await loadCommitteeSnapshot(teams, season);
  if (!snapshot) return teams;

  const { byTeamId, checkedAt, firstSeenAt, source, sourceUrl } = snapshot;
  const conferenceIds = new Set(snapshot.conferenceIds);
  const ncaa = teams.find(team => team.ncaaSheet)?.ncaaSheet;
  const info: CommitteeSourceInfo = {
    season, checkedAt, firstSeenAt, source, sourceUrl,
    gamesThrough: snapshot.gamesThrough, conferenceCount: conferenceIds.size, fromConference: false,
    checkOverdue: source === "live" && Date.now() - Date.parse(checkedAt) > 36 * 60 * 60 * 1000,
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
  const conferenceInfo = { ...info, fromConference: true };
  return teams.map(team => {
    const row = byTeamId[team.id];
    if (conferenceIds.has(team.id)) {
      return { ...team, committee: withSeasonRanks(row, team, season), committeeSource: conferenceInfo };
    }
    return { ...team, committee: row, committeeSource: info };
  });
}
