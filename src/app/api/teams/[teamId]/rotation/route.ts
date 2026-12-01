import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/data/team-repo";
import { currentBasketballSeason } from "@/lib/metrics/team-season";
import { rotationSnapshot, type ScoutingRow } from "@/lib/scouting/team-scouting";

type RotationRow = Pick<ScoutingRow, "players" | "roster" | "recent_games" | "previous_roster_ids"> & {
  games: number | null;
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ teamId: string }> }) {
  const { teamId } = await params;
  const season = currentBasketballSeason();
  if (!teamId || teamId.length > 128 || request.nextUrl.searchParams.get("season") !== String(season)) {
    return NextResponse.json({ error: "Choose a current-season team." }, { status: 400 });
  }
  const { data, error } = await getSupabaseServerClient().from("team_scouting")
    .select("roster,previous_roster_ids,players,recent_games,games:scoring->games")
    .eq("team_id", teamId).eq("season", season).maybeSingle<RotationRow>();
  if (error) return NextResponse.json({ error: "Rotation data is unavailable." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Team data is pending." }, { status: 404 });
  return NextResponse.json(rotationSnapshot(data, data.games), { headers: { "Cache-Control": "no-store" } });
}
