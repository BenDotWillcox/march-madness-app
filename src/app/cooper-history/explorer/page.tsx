import type { Metadata } from "next";
import { HistoryPage } from "@/components/cooper-history/history-page";
import { TeamExplorer } from "@/components/cooper-history/team-explorer";
import { normalizeHistoryRange } from "@/lib/cooper-history/range";
import { getHistorySeasons, getHistorySeries, getHistoryTeams } from "@/lib/cooper-history/rankings";
import { getExplorerSelection } from "@/lib/cooper-history/selection";

export const metadata: Metadata = {
  title: "Team Explorer | Cooper History",
  description: "Compare college basketball programs by their season-ending Cooper Elo over time.",
};

type Params = { team?: string | string[]; from?: string | string[]; to?: string | string[] };

export default async function ExplorerPage({ searchParams }: { searchParams: Promise<Params> }) {
  const [{ team, from, to }, teams, seasons] = await Promise.all([searchParams, getHistoryTeams(), getHistorySeasons()]);
  const requested = typeof team === "string" ? [team] : team;
  const selected = getExplorerSelection(requested, teams);
  const range = normalizeHistoryRange(Array.isArray(from) ? from[0] : from, Array.isArray(to) ? to[0] : to, seasons);
  const series = await getHistorySeries(selected);
  return (
    <HistoryPage title="Team Explorer" description="Compare season-ending Cooper Elo across teams and eras." seasons={seasons}>
      <TeamExplorer
        key={JSON.stringify([selected, range])}
        teams={teams}
        seasons={seasons}
        initialRange={range}
        initialSeries={series}
      />
    </HistoryPage>
  );
}
