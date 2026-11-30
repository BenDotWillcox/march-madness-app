import "server-only";
import Papa from "papaparse";
import { HISTORY_TEAM_LIMIT } from "./selection";

export { normalizeHistoryRange } from "./range";

export type HistoryRanking = {
  team: string;
  totalElo: number;
  averageElo: number;
  observedSeasons: number;
  rangeSeasons: number;
};

export type HistorySeries = {
  team: string;
  points: { season: number; elo: number }[];
};

// The original Cooper visualization's immutable snapshot of Silver Bulletin's
// season-ending men's ratings. Parse it once for rankings and team comparisons.
const archiveUrl =
  "https://raw.githubusercontent.com/BenDotWillcox/web/9fd5126976884d7e1b64b0ae465e2a53213f0918/public/data/Cooper_elo_data.csv";

type Archive = {
  seasons: number[];
  teams: Map<string, Map<number, number>>;
};

async function loadArchive(): Promise<Archive> {
  const response = await fetch(archiveUrl, {
    cache: "force-cache",
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Cooper archive returned HTTP ${response.status}.`);

  const csv = Papa.parse<Record<string, string>>(await response.text(), {
    header: true,
    skipEmptyLines: "greedy",
  });
  if (csv.errors.length || !csv.data.length) throw new Error("Invalid Cooper archive.");

  const seasons = new Set<number>();
  const teams = new Map<string, Map<number, number>>();
  for (const row of csv.data) {
    const team = row.sb_name?.trim();
    const season = Number(row.season);
    const elo = Number(row.b_xelo_n);
    if (!team || !Number.isInteger(season) || season <= 0 || !row.b_xelo_n?.trim() || !Number.isFinite(elo)) {
      throw new Error("Invalid Cooper team-season observation.");
    }
    const observations = teams.get(team) ?? new Map<number, number>();
    if (observations.has(season)) throw new Error("Duplicate Cooper team-season observation.");
    observations.set(season, elo);
    teams.set(team, observations);
    seasons.add(season);
  }

  return { seasons: [...seasons].sort((a, b) => a - b), teams };
}

let archivePromise: Promise<Archive> | undefined;

function getArchive(): Promise<Archive> {
  archivePromise ??= loadArchive().catch((error) => {
    archivePromise = undefined;
    throw error;
  });
  return archivePromise;
}

export async function getHistorySeasons(): Promise<number[]> {
  return [...(await getArchive()).seasons];
}

export async function getHistoryTeams(): Promise<string[]> {
  const { teams } = await getArchive();
  return Array.from(teams.keys()).sort((left, right) => left.localeCompare(right));
}

export async function getHistorySeries(teams: string[]): Promise<HistorySeries[]> {
  const selected = [...new Set(teams)];
  if (selected.length > HISTORY_TEAM_LIMIT) {
    throw new RangeError(`Choose up to ${HISTORY_TEAM_LIMIT} teams to compare.`);
  }
  if (!selected.length) return [];

  const archive = await getArchive();
  return selected.map((team) => {
    const observations = archive.teams.get(team);
    if (!observations) throw new RangeError("Choose a team from the COOPER archive.");
    const points = Array.from(observations, ([season, elo]) => ({ season, elo }));
    points.sort((left, right) => left.season - right.season);
    return { team, points };
  });
}

export async function getHistoryRankings(from: number, to: number): Promise<HistoryRanking[]> {
  const { seasons, teams } = await getArchive();
  if (!seasons.includes(from) || !seasons.includes(to) || from > to) {
    throw new RangeError("Choose an available start and end season in chronological order.");
  }
  const rangeSeasons = to - from + 1;
  const rankings: HistoryRanking[] = [];
  for (const [team, observations] of teams) {
    let totalElo = 0;
    let observedSeasons = 0;
    for (const [season, elo] of observations) {
      if (season < from || season > to) continue;
      totalElo += elo;
      observedSeasons += 1;
    }
    if (observedSeasons > 0) {
      rankings.push({ team, totalElo, averageElo: totalElo / observedSeasons, observedSeasons, rangeSeasons });
    }
  }
  return rankings
    .sort((a, b) => b.averageElo - a.averageElo || a.team.localeCompare(b.team))
    .slice(0, 25);
}
