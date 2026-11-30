import type { Metadata } from "next";
import { HistoryCards } from "@/components/cooper-history/rankings";
import { getHistoryRankings, getHistorySeasons } from "@/lib/cooper-history/rankings";
import { normalizeHistoryRange } from "@/lib/cooper-history/range";

export const metadata: Metadata = {
  title: "Cooper History | March Madness",
  description: "Explore college basketball’s top 25 programs by average historical Cooper Elo.",
};

type Params = { from?: string | string[]; to?: string | string[] };

export default async function CooperHistoryPage({ searchParams }: { searchParams: Promise<Params> }) {
  const [{ from, to }, seasons] = await Promise.all([searchParams, getHistorySeasons()]);
  const range = normalizeHistoryRange(
    Array.isArray(from) ? from[0] : from,
    Array.isArray(to) ? to[0] : to,
    seasons,
  );
  const rankings = await getHistoryRankings(...range);

  return (
    <div className="court-layout">
      <header className="court-masthead" data-court-surface>
        <div>
          <p className="court-kicker">Season archive <span>{seasons[0]}–{seasons[seasons.length - 1]}</span></p>
          <h1 className="court-title">Cooper History</h1>
          <p className="court-deck">Explore the top 25 programs by average season-ending Cooper Elo.</p>
        </div>
      </header>
      <HistoryCards
        key={range.join("-")}
        seasons={seasons}
        initialRange={range}
        initialRankings={rankings}
      />
      <footer className="mt-6 text-sm text-muted-foreground">
        Historical ratings from{" "}
        <a className="font-medium underline underline-offset-4" href="https://www.natesilver.net/p/cooper-mens-ncaa-basketball-power-ratings">
          Silver Bulletin’s COOPER archive
        </a>.
      </footer>
    </div>
  );
}
