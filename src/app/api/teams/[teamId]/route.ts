import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { teamRepo } from "@/lib/data/team-repo";
import { teamInputSchema, teamSheetSchema } from "@/lib/schema/team";
import { requestedTournamentSeason } from "@/lib/bracket/season";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const runtime = "nodejs";

type Params = {
  params: Promise<{
    teamId: string;
  }>;
};

export async function GET(request: Request, context: Params) {
  const { teamId } = await context.params;
  const requestedSeason = new URL(request.url).searchParams.get("season");
  const season = requestedSeason ? requestedTournamentSeason(requestedSeason, currentBasketballSeason()) : undefined;
  const team = await teamRepo.getTeam(teamId, season);

  if (!team) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  return NextResponse.json({ team: season ? teamForSeason(team, season) : teamSheetSchema.parse(team) });
}

export async function PUT(request: Request, context: Params) {
  try {
    const { teamId } = await context.params;
    const json = await request.json();
    const payload = teamInputSchema.parse({ ...json, id: teamId });
    const team = await teamRepo.upsertTeam(payload);

    return NextResponse.json({ team: teamSheetSchema.parse(team) });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Invalid team payload",
          issues: error.issues,
        },
        { status: 400 },
      );
    }

    return NextResponse.json({ error: "Failed to update team" }, { status: 500 });
  }
}

export async function DELETE(_: Request, context: Params) {
  const { teamId } = await context.params;
  const deleted = await teamRepo.deleteTeam(teamId);

  if (!deleted) {
    return NextResponse.json({ error: "Team not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
