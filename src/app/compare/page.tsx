import { CompareView } from "@/components/compare/compare-view";
import { loadPublishedBracket } from "@/lib/data/bracket-repo";
import { requestedTournamentSeason } from "@/lib/bracket/season";
import { teamRepo } from "@/lib/data/team-repo";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ComparePageProps = {
  searchParams?: Promise<{
    teamA?: string;
    teamB?: string;
    bracketGameId?: string;
    season?: string | string[];
  }>;
};

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const params = (await searchParams) ?? {};
  const currentSeason = currentBasketballSeason();
  const requestedSeason = requestedTournamentSeason(params.season, currentSeason);
  const [teams, bracketState] = await Promise.all([teamRepo.listTeams(), loadPublishedBracket(requestedSeason)]);
  const bracketGame = bracketState?.games.find((game) => game.id === params.bracketGameId);
  const season = bracketState?.year ?? currentSeason;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold">Compare Teams</h2>
        <p className="text-sm text-muted-foreground">
          {season === currentSeason ? "Side-by-side team sheet comparison for live matchup decisions." : `${season} tournament archive`}
        </p>
      </div>

      <CompareView
        teams={teams.map((team) => teamForSeason(team, season))}
        initialTeamAId={params.teamA ?? bracketGame?.home.teamId ?? undefined}
        initialTeamBId={params.teamB ?? bracketGame?.away.teamId ?? undefined}
        bracketState={bracketState ?? undefined}
      />
    </div>
  );
}
