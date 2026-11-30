import { getHistoryRankings, getHistorySeasons, normalizeHistoryRange, type HistoryRanking } from "@/lib/cooper-history/rankings";

const headers = { "Cache-Control": "public, max-age=3600, s-maxage=86400" };

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    const seasons = await getHistorySeasons();
    const vary = params.get("vary");
    if (vary !== null) {
      if (vary !== "from" && vary !== "to") {
        return Response.json({ error: "Choose from or to as the variable season." }, { status: 400 });
      }
      const fixed = vary === "from" ? "to" : "from";
      const year = params.get(fixed);
      const anchor = Number(year);
      if (!year || !/^\d{4}$/.test(year) || !seasons.includes(anchor)) {
        return Response.json({ error: `Choose an available ${fixed} season.` }, { status: 400 });
      }

      // One slider keeps the other endpoint fixed. Prepare just the top 25 for
      // each position on that slider so dragging can update without a round trip.
      const windows: Record<number, HistoryRanking[]> = {};
      for (const season of seasons) {
        const from = vary === "from" ? season : anchor;
        const to = vary === "to" ? season : anchor;
        if (from <= to) windows[season] = await getHistoryRankings(from, to);
      }
      return Response.json({ windows }, { headers });
    }
    const [from, to] = normalizeHistoryRange(params.get("from"), params.get("to"), seasons);
    const rankings = await getHistoryRankings(from, to);
    return Response.json({ rankings }, { headers });
  } catch (error) {
    console.error("Could not load Cooper history rankings.", error);
    return Response.json({ error: "The historical ratings are temporarily unavailable." }, { status: 503 });
  }
}
