import type { Metadata } from "next";
import { HistoryPage } from "@/components/cooper-history/history-page";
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
    <HistoryPage title="Cooper History" description="Explore the top 25 programs by average season-ending Cooper Elo." seasons={seasons}>
      <HistoryCards
        key={range.join("-")}
        seasons={seasons}
        initialRange={range}
        initialRankings={rankings}
      />
    </HistoryPage>
  );
}
