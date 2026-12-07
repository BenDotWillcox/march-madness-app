import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { teamRepo } from "@/lib/data/team-repo";
import { teamInputSchema, teamSheetSchema } from "@/lib/schema/team";
import { requestedTournamentSeason } from "@/lib/bracket/season";
import { currentBasketballSeason, teamForSeason } from "@/lib/metrics/team-season";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const requestedSeason = new URL(request.url).searchParams.get("season") ?? undefined;
  const season = requestedTournamentSeason(requestedSeason, currentBasketballSeason());
  const teams = await teamRepo.listTeams(season);
  if (requestedSeason) return NextResponse.json({ teams: teams.map(team => teamForSeason(team, season)) });
  return NextResponse.json({ teams: teamSheetSchema.array().parse(teams) });
}

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const payload = teamInputSchema.parse(json);
    const team = await teamRepo.upsertTeam(payload);

    return NextResponse.json({ team: teamSheetSchema.parse(team) }, { status: 201 });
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

    return NextResponse.json({ error: "Failed to create team" }, { status: 500 });
  }
}
