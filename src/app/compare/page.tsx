import { CompareView } from "@/components/compare/compare-view";
import { loadBracketState } from "@/lib/data/bracket-repo";
import { teamRepo } from "@/lib/data/team-repo";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ComparePageProps = {
  searchParams?: Promise<{
    teamA?: string;
    teamB?: string;
    bracketGameId?: string;
  }>;
};

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const [teams, bracketState] = await Promise.all([teamRepo.listTeams(), loadBracketState()]);
  const params = (await searchParams) ?? {};
  const bracketGame = bracketState.games.find((game) => game.id === params.bracketGameId);
  const season = bracketGame ? bracketState.year : currentBasketballSeason();

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold">Compare Teams</h2>
        <p className="text-sm text-muted-foreground">
          Side-by-side team sheet comparison for live matchup decisions.
        </p>
      </div>

      <CompareView
        teams={teams.map((team) => teamForSeason(team, season))}
        initialTeamAId={params.teamA ?? bracketGame?.home.teamId ?? undefined}
        initialTeamBId={params.teamB ?? bracketGame?.away.teamId ?? undefined}
        bracketState={bracketState}
      />
    </div>
  );
}
