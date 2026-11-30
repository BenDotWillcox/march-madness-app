import type { BoardTeam, CourtsidePick } from "./types";

// Fictional tickets used only by the explicitly labelled sample board.
const matchups = [
  ["Kansas", "Duke", "Kansas +4.5"],
  ["Auburn", "Alabama", "Over 154.5"],
  ["North Carolina", "Kentucky", "Kentucky moneyline"],
  ["Gonzaga", "Purdue", "Purdue −2.5"],
  ["Michigan", "Michigan St.", "Under 147.5"],
  ["Arizona", "UCLA", "Arizona −3.5"],
  ["Tennessee", "Florida", "Florida +2.5"],
  ["Houston", "Baylor", "Houston moneyline"],
  ["Wisconsin", "Marquette", "Over 145.5"],
  ["Texas Tech", "Texas", "Texas Tech −1.5"],
  ["Illinois", "Indiana", "Indiana +5.5"],
  ["Louisville", "Clemson", "Under 149.5"],
  ["Iowa St.", "Creighton", "Creighton +3.5"],
  ["Arkansas", "Oregon", "Arkansas moneyline"],
  ["Villanova", "Georgetown", "Villanova −4.5"],
  ["Maryland", "Ohio St.", "Over 142.5"],
] as const;

export function samplePicks(teams: BoardTeam[]): CourtsidePick[] {
  const byName = new Map(teams.map((team) => [team.name, team.id]));
  return matchups.flatMap(([first, second, pick], index) => {
    const teamA = byName.get(first);
    const teamB = byName.get(second);
    return teamA && teamB ? [{ id: `sample-${index + 1}`, teamA, teamB, pick, bettor: "" }] : [];
  });
}
