import { getHistoryRankings, getHistorySeasons, normalizeHistoryRange } from "@/lib/cooper-history/rankings";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    const seasons = await getHistorySeasons();
    const [from, to] = normalizeHistoryRange(params.get("from"), params.get("to"), seasons);
    const rankings = await getHistoryRankings(from, to);
    return Response.json({ rankings }, {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  } catch (error) {
    console.error("Could not load Cooper history rankings.", error);
    return Response.json({ error: "The historical ratings are temporarily unavailable." }, { status: 503 });
  }
}
