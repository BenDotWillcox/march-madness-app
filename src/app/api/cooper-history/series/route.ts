import { getHistorySeries } from "@/lib/cooper-history/rankings";

export async function GET(request: Request) {
  const teams = new URL(request.url).searchParams.getAll("team");
  try {
    const series = await getHistorySeries(teams);
    return Response.json({ series }, {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  } catch (error) {
    if (error instanceof RangeError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error("Could not load Cooper team histories.", error);
    return Response.json({ error: "Historical team ratings are temporarily unavailable." }, { status: 503 });
  }
}
