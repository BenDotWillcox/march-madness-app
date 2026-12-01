import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/data/team-repo";
import { loadTeamScouting } from "@/lib/data/team-scouting";
import { loadLeagueBenchmarks } from "@/lib/data/league-benchmarks";
import { currentBasketballSeason } from "@/lib/metrics/team-season";

export async function POST(request: NextRequest, { params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  const season = currentBasketballSeason();
  if (!teamId || teamId.length > 128 || request.nextUrl.searchParams.get("season") !== String(season)) {
    return NextResponse.json({ error: "Choose a current-season team." }, { status: 400 });
  }
  const { data: status, error } = await getSupabaseServerClient().rpc("request_team_lineups", {
    p_team_id: teamId, p_season: season,
  });
  if (error) return NextResponse.json({ error: "Lineup refresh is unavailable." }, { status: 503 });
  if (status === "inactive") return NextResponse.json({ error: "Team unavailable." }, { status: 404 });
  const [sheet, league] = await Promise.all([loadTeamScouting(teamId, season), loadLeagueBenchmarks(season)]);
  return NextResponse.json({
    lineups: sheet?.lineups ?? null, lineupsFetchedAt: sheet?.lineupsFetchedAt ?? null, league, queued: status === "queued",
  }, { headers: { "Cache-Control": "no-store" } });
}
