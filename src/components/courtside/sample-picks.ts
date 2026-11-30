import type { PickView } from "./live-types";
import type { BoardTeam, CourtsidePick } from "./types";

type Ticket =
  | { market: "spread" | "moneyline"; side: 0 | 1; line: number }
  | { market: "over" | "under"; line: number };

type SampleGame = {
  teams: [string, string];
  ticket: Ticket;
  // Scores follow display order. A null quote models a suspended market.
  state: { tip: string } | { clock: string; scores: [number, number]; quote: number | null };
};

const games: SampleGame[] = [
  { teams: ["Kansas", "Duke"], ticket: { market: "spread", side: 0, line: 4.5 },
    state: { clock: "2nd · 6:42", scores: [61, 64], quote: 2.5 } },
  { teams: ["Auburn", "Alabama"], ticket: { market: "over", line: 154.5 },
    state: { clock: "2nd · 8:19", scores: [52, 57], quote: 150.5 } },
  { teams: ["North Carolina", "Kentucky"], ticket: { market: "moneyline", side: 1, line: 125 },
    state: { clock: "1st · 11:07", scores: [14, 13], quote: 125 } },
  { teams: ["Gonzaga", "Purdue"], ticket: { market: "spread", side: 1, line: -2.5 },
    state: { tip: "7:10 PM CT" } },
  { teams: ["Michigan", "Michigan St."], ticket: { market: "under", line: 147.5 },
    state: { clock: "2nd · 0:28", scores: [70, 74], quote: null } },
  { teams: ["Arizona", "UCLA"], ticket: { market: "spread", side: 0, line: -3.5 },
    state: { clock: "2nd · 12:16", scores: [49, 45], quote: -6.5 } },
  { teams: ["Tennessee", "Florida"], ticket: { market: "spread", side: 1, line: 2.5 },
    state: { clock: "2nd · 4:20", scores: [68, 63], quote: 5.5 } },
  { teams: ["Houston", "Baylor"], ticket: { market: "moneyline", side: 0, line: -145 },
    state: { clock: "1st · 3:04", scores: [36, 27], quote: -210 } },
  { teams: ["Wisconsin", "Marquette"], ticket: { market: "over", line: 145.5 },
    state: { tip: "6:25 PM CT" } },
  { teams: ["Texas Tech", "Texas"], ticket: { market: "spread", side: 0, line: -1.5 },
    state: { clock: "1st · 9:52", scores: [16, 15], quote: -1.5 } },
  { teams: ["Illinois", "Indiana"], ticket: { market: "spread", side: 1, line: 5.5 },
    state: { clock: "2nd · 2:11", scores: [71, 64], quote: null } },
  { teams: ["Louisville", "Clemson"], ticket: { market: "under", line: 149.5 },
    state: { clock: "1st · 4:15", scores: [25, 27], quote: 143.5 } },
  { teams: ["Iowa St.", "Creighton"], ticket: { market: "spread", side: 1, line: 3.5 },
    state: { tip: "8:40 PM CT" } },
  { teams: ["Arkansas", "Oregon"], ticket: { market: "moneyline", side: 0, line: 110 },
    state: { clock: "2nd · 5:35", scores: [58, 66], quote: 230 } },
  { teams: ["Villanova", "Georgetown"], ticket: { market: "spread", side: 0, line: -4.5 },
    state: { clock: "1st · 7:38", scores: [21, 19], quote: -3.5 } },
  { teams: ["Maryland", "Ohio St."], ticket: { market: "over", line: 142.5 },
    state: { clock: "2nd · 10:45", scores: [54, 56], quote: 151.5 } },
];

function lineLabel({ teams, ticket }: SampleGame, line: number) {
  if ("side" in ticket) {
    const signed = line < 0 ? `−${Math.abs(line)}` : `+${line}`;
    return `${teams[ticket.side]}${ticket.market === "moneyline" ? " ML" : ""} ${signed}`;
  }
  return `${ticket.market === "over" ? "Over" : "Under"} ${line}`;
}

// Decimal payout compares American prices across the +100 / −100 boundary.
function payout(price: number) {
  return price < 0 ? 1 + 100 / -price : 1 + price / 100;
}

function marketEdge(ticket: Ticket, quote: number) {
  if (ticket.market === "moneyline") return payout(ticket.line) - payout(quote);
  return ticket.market === "over" ? quote - ticket.line : ticket.line - quote;
}

function scoreEdge(ticket: Ticket, scores: [number, number]) {
  if ("side" in ticket) {
    const margin = scores[ticket.side] - scores[1 - ticket.side];
    return ticket.market === "spread" ? margin + ticket.line : margin;
  }
  const total = scores[0] + scores[1];
  return ticket.market === "over" ? total - ticket.line : ticket.line - total;
}

function sampleView(game: SampleGame): PickView {
  const { state, ticket } = game;
  if ("tip" in state) {
    return { status: "Scheduled", detail: state.tip, scoreA: null, scoreB: null, liveLine: "—",
      tone: "neutral", comparison: "", source: "" };
  }
  const { quote, scores } = state;
  const edge = quote === null ? scoreEdge(ticket, scores) : marketEdge(ticket, quote);
  return {
    status: "Live", detail: state.clock, scoreA: scores[0], scoreB: scores[1],
    liveLine: quote === null ? "Suspended" : lineLabel(game, quote),
    tone: edge > 0 ? "green" : edge < 0 ? "red" : "yellow",
    comparison: edge > 0 ? "Ticket ahead" : edge < 0 ? "Ticket behind" : "Even",
    source: quote === null ? "Score vs. ticket" : "",
  };
}

export function sampleBoard(teams: BoardTeam[]) {
  const byName = new Map(teams.map((team) => [team.name, team.id]));
  const picks: CourtsidePick[] = [];
  const views: Record<string, PickView> = {};
  for (const [index, game] of games.entries()) {
    const teamA = byName.get(game.teams[0]);
    const teamB = byName.get(game.teams[1]);
    if (!teamA || !teamB) continue;
    const id = `sample-${index + 1}`;
    picks.push({ id, teamA, teamB, pick: lineLabel(game, game.ticket.line), bettor: "" });
    views[id] = sampleView(game);
  }
  return { picks, views };
}
