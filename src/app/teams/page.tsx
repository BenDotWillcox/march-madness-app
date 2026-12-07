import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { TeamsTable } from "@/components/teams/teams-table";
import { Button } from "@/components/ui/button";
import { listTeamsWithCommittee } from "@/lib/data/committee-teams";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function TeamsPage() {
  const season = currentBasketballSeason();
  const teams = await listTeamsWithCommittee(season);

  return (
    <div className="court-layout">
      <div className="court-masthead directory-masthead" data-court-surface>
        <div>
          <p className="court-kicker">{season - 1}–{String(season).slice(-2)} season <span>/</span> Division I</p>
          <h1 className="court-title">Team directory</h1>
          <p className="court-deck max-md:hidden">Team sheets, rankings, and scouting notes.</p>
        </div>

        {teams.length > 1 ? (
          <Button asChild size="lg" className="court-action">
            <Link href={`/compare?teamA=${teams[0].id}&teamB=${teams[1].id}`}><span><span className="max-md:hidden">Quick </span>Compare</span> <ArrowUpRight aria-hidden="true" /></Link>
          </Button>
        ) : null}
      </div>

      <TeamsTable teams={teams.map((team) => teamForSeason(team, season))} />
    </div>
  );
}
