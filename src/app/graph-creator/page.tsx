import { GraphCreator } from "@/components/graph-creator/graph-creator";
import { loadScoringCohort } from "@/lib/data/scoring-medians";
import { teamRepo } from "@/lib/data/team-repo";
import { toGraphTeam } from "@/lib/graph-creator/metrics";
import { currentBasketballSeason } from "@/lib/metrics/team-season";

export const metadata = {
  title: "Graph Creator | March Madness",
  description: "Plot Division I basketball teams by two metrics and filter by conference or NCAA NET rank.",
};

export const dynamic = "force-dynamic";

export default async function GraphCreatorPage() {
  const season = currentBasketballSeason();
  const [teams, cohort] = await Promise.all([teamRepo.listTeams(season), loadScoringCohort(season)]);
  const scoringByTeam = new Map(cohort?.map(row => [row.teamId, row]));
  return (
    <div className="court-layout">
      <div className="court-masthead" data-court-surface>
        <div>
          <p className="court-kicker">{season - 1}–{String(season).slice(-2)} season <span>/</span> Division I</p>
          <h1 className="court-title">Graph Creator</h1>
        </div>
      </div>
      <GraphCreator teams={teams.map(team => toGraphTeam(team, season, scoringByTeam.get(team.id)))} />
    </div>
  );
}
