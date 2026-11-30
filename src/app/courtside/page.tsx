import type { Metadata } from "next";
import { Scoreboard } from "@/components/courtside/scoreboard";
import { teamRepo } from "@/lib/data/team-repo";
import { currentBasketballSeason } from "@/lib/metrics/team-season";
import { getTeamLogoPath } from "@/lib/team-logo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Courtside Scoreboard | March Madness",
  description: "Put your group’s basketball picks on one room-sized scoreboard.",
};

export default async function CourtsidePage() {
  const teams = await teamRepo.listTeams(currentBasketballSeason());
  return (
    <Scoreboard teams={teams.map(({ id, name, teamColor }) => ({
      id, name, logo: getTeamLogoPath(name), color: teamColor ?? "#516875",
    }))} />
  );
}
