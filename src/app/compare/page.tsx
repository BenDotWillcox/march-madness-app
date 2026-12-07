import { CompareView } from "@/components/compare/compare-view";
import { loadPublishedBracket } from "@/lib/data/bracket-repo";
import { requestedTournamentSeason } from "@/lib/bracket/season";
import { listTeamsWithCommittee } from "@/lib/data/committee-teams";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type ComparePageProps = {
  searchParams?: Promise<{
    teamA?: string;
    teamB?: string;
    pickOpponent?: string;
    bracketGameId?: string;
    season?: string | string[];
    view?: string;
  }>;
};

export default async function ComparePage({ searchParams }: ComparePageProps) {
  const params = (await searchParams) ?? {};
  const currentSeason = currentBasketballSeason();
  const season = requestedTournamentSeason(params.season, currentSeason);
  const [teams, bracketState] = await Promise.all([listTeamsWithCommittee(season), loadPublishedBracket(season)]);
  const bracketGame = bracketState?.games.find((game) => game.id === params.bracketGameId);

  return (
    <div className="court-layout">
      <div className="court-masthead" data-court-surface>
        <div>
          <p className="court-kicker">{season - 1}–{String(season).slice(-2)} season <span>/</span> {season === currentSeason ? "Division I" : "Tournament archive"}</p>
          <h1 className="court-title">Compare teams</h1>
        </div>
      </div>

      <CompareView
        teams={teams.map((team) => teamForSeason(team, season))}
        season={season}
        initialTeamAId={params.teamA ?? bracketGame?.home.teamId ?? undefined}
        initialTeamBId={params.teamB ?? bracketGame?.away.teamId ?? undefined}
        initialLineupView={params.view === "lineups"}
        initialOpponentPicker={params.pickOpponent === "1" && Boolean(params.teamA) && !params.teamB}
        bracketState={bracketState ?? undefined}
      />
    </div>
  );
}
