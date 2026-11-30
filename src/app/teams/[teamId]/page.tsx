import Link from "next/link";
import { notFound } from "next/navigation";
import { TeamSheetEditor } from "@/components/teams/team-sheet-editor";
import { Button } from "@/components/ui/button";
import { teamRepo } from "@/lib/data/team-repo";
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
  const season = currentBasketballSeason();
  const [team, notes, allTeams, bracketState] = await Promise.all([
    teamRepo.getTeam(teamId),
    teamRepo.listNotes(teamId),
    teamRepo.listTeams(),
    loadPublishedBracket(requestedTournamentSeason(travelSeason, season)),
  ]);

  if (!team) {
    notFound();
  }

  const otherTeam = allTeams.find((candidate) => candidate.id !== team.id);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{team.name} Team Sheet</h1>

        {otherTeam ? (
          <Button asChild variant="outline">
            <Link href={`/compare?teamA=${team.id}&teamB=${otherTeam.id}`}>Compare Matchup</Link>
          </Button>
        ) : null}
      </div>

      <TeamSheetEditor
        team={team}
        season={season}
        notes={notes}
        allTeams={allTeams.map((candidate) => teamForSeason(candidate, season))}
        bracketState={bracketState}
      />
    </div>
  );
}
