import Link from "next/link";
import { notFound } from "next/navigation";
import { TeamSheetEditor } from "@/components/teams/team-sheet-editor";
import { TeamNameWithLogo } from "@/components/teams/team-name-with-logo";
import { Button } from "@/components/ui/button";
import { teamRepo } from "@/lib/data/team-repo";
import { listTeamsWithCommittee } from "@/lib/data/committee-teams";
import { loadTeamScouting } from "@/lib/data/team-scouting";
import { loadLeagueBenchmarks } from "@/lib/data/league-benchmarks";
import { loadScoringCohort } from "@/lib/data/scoring-medians";
import { teamScoringBenchmarks } from "@/lib/scouting/scoring-mix";
import { loadPublishedBracket } from "@/lib/data/bracket-repo";
import { requestedTournamentSeason } from "@/lib/bracket/season";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type TeamPageProps = {
  params: Promise<{
    teamId: string;
  }>;
  searchParams: Promise<{ travelSeason?: string | string[] }>;
};

export default async function TeamPage({ params, searchParams }: TeamPageProps) {
  const [{ teamId }, { travelSeason }] = await Promise.all([params, searchParams]);
  const currentSeason = currentBasketballSeason();
  const [team, notes] = await Promise.all([
    teamRepo.getTeam(teamId),
    teamRepo.listNotes(teamId),
  ]);

  if (!team || (team.firstD1Season != null && team.firstD1Season > currentSeason)) {
    notFound();
  }

  const season = Math.min(team.lastD1Season ?? currentSeason, currentSeason);
  const archived = season < currentSeason;
  const [allTeams, bracketState, scouting, league, scoringCohort] = await Promise.all([
    listTeamsWithCommittee(season),
    loadPublishedBracket(requestedTournamentSeason(travelSeason, season)),
    archived ? null : loadTeamScouting(team.id, season),
    archived ? null : loadLeagueBenchmarks(season),
    archived ? null : loadScoringCohort(season),
  ]);
  const scoringMedians = scoringCohort && scouting?.scoring
    ? teamScoringBenchmarks(scoringCohort, team.id, scouting.scoring)
    : null;
  const otherTeam = allTeams.find((candidate) => candidate.id !== team.id);

  return (
    <div className="court-layout">
      <div className="court-masthead max-md:!py-4" data-court-surface>
        <div>
          <p className="court-kicker">{season - 1}–{String(season).slice(-2)} {archived ? "Division I archive" : "season"} <span>/</span> Team sheet</p>
          <h1 className="court-title max-md:!text-[2.65rem]" aria-label={team.name}>
            <TeamNameWithLogo teamName={team.name} logoSize={34} className="max-md:[&>img]:block md:[&>img]:hidden lg:[&>img]:block" />
          </h1>
          <p className="court-deck hidden md:block lg:hidden">{team.conference}</p>
        </div>

        {otherTeam ? (
          <Button asChild className="court-action max-md:hidden">
            <Link href={{ pathname: "/compare", query: { teamA: team.id, teamB: otherTeam.id, season } }}>Compare Matchup</Link>
          </Button>
        ) : null}
      </div>

      <TeamSheetEditor
        canCompare={Boolean(otherTeam)}
        team={allTeams.find(candidate => candidate.id === team.id) ?? team}
        season={season}
        notes={notes}
        allTeams={allTeams.map((candidate) => teamForSeason(candidate, season))}
        bracketState={bracketState}
        scouting={scouting}
        league={league}
        scoringMedians={scoringMedians}
      />
    </div>
  );
}
