import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Trophy } from "lucide-react";
import { BracketView } from "@/components/bracket/bracket-view";
import { Button } from "@/components/ui/button";
import { requestedTournamentSeason, unpublishedBracketMessage } from "@/lib/bracket/season";
import { loadPublishedBracket } from "@/lib/data/bracket-repo";
import { listTeamsWithCommittee } from "@/lib/data/committee-teams";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function BracketEmblem() {
  const branch = (
    <div className="flex h-12 w-20 items-center">
      <div className="flex h-full flex-1 flex-col justify-between">
        <span className="h-4 rounded-r-sm border-y-2 border-r-2" />
        <span className="h-4 rounded-r-sm border-y-2 border-r-2" />
      </div>
      <span className="h-8 flex-1 rounded-r-sm border-y-2 border-r-2" />
      <span className="w-3 border-t-2" />
    </div>
  );

  return (
    <div aria-hidden="true" className="mb-7 flex items-center justify-center text-primary [&_span]:border-current">
      {branch}
      <div className="grid size-12 place-items-center rounded-full border-2 border-current">
        <Trophy className="size-5" />
      </div>
      <div className="-scale-x-100">{branch}</div>
    </div>
  );
}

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

  if (!bracket) {
    return (
      <div className="pointer-events-none mx-auto max-w-2xl py-8 sm:py-16">
        <header className="pointer-events-auto rounded-2xl border bg-card px-5 py-10 text-center text-card-foreground shadow-sm sm:px-12 sm:py-14">
          <BracketEmblem />
          <h1 className="text-balance text-4xl leading-none font-black tracking-tighter sm:text-6xl">
            {year} Tournament Bracket
          </h1>
          <p className="mx-auto mt-5 max-w-[39ch] text-pretty text-base leading-relaxed text-muted-foreground">
            {unpublishedBracketMessage(year)}
          </p>
          {previous && (
            <Button asChild className="mt-7">
              <Link href={`/bracket?season=${previous.year}`}>See the previous year <ArrowRight /></Link>
            </Button>
          )}
        </header>
      </div>
    );
  }

  const teams = await listTeamsWithCommittee(year);
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-sm">
        <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">{year} Tournament Bracket</h1>
        {previous && (
          <Button asChild variant="outline">
            <Link href={`/bracket?season=${previous.year}`}>See the previous year <ArrowRight /></Link>
          </Button>
        )}
        {archived && (
          <Button asChild variant="outline">
            <Link href="/bracket"><ArrowLeft /> Back to this year’s bracket</Link>
          </Button>
        )}
      </header>
      <BracketView
        key={year}
        teams={teams.map((team) => teamForSeason(team, year))}
        initialState={bracket}
      />
    </div>
  );
}
