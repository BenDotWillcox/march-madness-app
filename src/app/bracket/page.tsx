import Link from "next/link";
import { notFound } from "next/navigation";
import { BracketView } from "@/components/bracket/bracket-view";
import { Button } from "@/components/ui/button";
import { requestedTournamentSeason, unpublishedBracketMessage } from "@/lib/bracket/season";
import { loadPublishedBracket } from "@/lib/data/bracket-repo";
import { teamRepo } from "@/lib/data/team-repo";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function BracketPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string | string[] }>;
}) {
  const { season } = await searchParams;
  const currentSeason = currentBasketballSeason();
  const year = requestedTournamentSeason(season, currentSeason);
  const archived = year < currentSeason;

  const [bracket, previous] = await Promise.all([
    loadPublishedBracket(year),
    archived ? null : loadPublishedBracket(year - 1),
  ]);
  if (archived && !bracket) notFound();
  const teams = bracket ? await teamRepo.listTeams(year) : [];

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <h1 className="text-2xl font-bold">{year} Tournament Bracket</h1>
        {!bracket && (
          <p className="text-muted-foreground">
            {unpublishedBracketMessage(year)}
          </p>
        )}
        {previous && (
          <Button asChild variant="outline">
            <Link href={`/bracket?season=${previous.year}`}>See the previous year</Link>
          </Button>
        )}
        {archived && (
          <Button asChild variant="outline">
            <Link href="/bracket">Back to this year’s bracket</Link>
          </Button>
        )}
      </header>
      {bracket && (
        <BracketView
          key={year}
          teams={teams.map((team) => teamForSeason(team, year))}
          initialState={bracket}
        />
      )}
    </div>
  );
}
