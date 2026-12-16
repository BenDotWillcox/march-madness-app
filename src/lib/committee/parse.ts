import type { CommitteeEntry, CommitteeTeam } from "./types";
import type { Team } from "../schema/team";

// Use the same provider labels and IDs as torvik.aliases in the season CSV importer.
const aliases: Record<string, string> = {
  "St. John's": "st-johns-ny",
  Connecticut: "uconn",
  Mississippi: "ole-miss",
  "N.C. State": "nc-st",
  "Saint Mary's": "saint-marys-ca",
  "South Florida": "south-fla",
  Charleston: "college-of-charleston",
  "St. Thomas": "st-thomas-mn",
  "Texas A&M Corpus Chris": "texas-am-corpus-christi",
  FIU: "florida-international",
  "UT Rio Grande Valley": "texas-rio-grande-valley",
  "Southern Miss": "southern-mississippi",
  "Little Rock": "arkansas-little-rock",
  "Cal Baptist": "california-baptist",
  "Nebraska Omaha": "omaha",
  "Grambling St.": "grambling",
  "Prairie View A&M": "prairie-view",
  "USC Upstate": "usc-upst",
  "Loyola MD": "loyola-maryland",
};

function normalize(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function teamIndex(teams: readonly CommitteeTeam[]) {
  const byName = new Map<string, string>();
  const ids = new Set(teams.map(team => team.id));
  if (!teams.length || ids.size !== teams.length) throw new Error("Invalid committee roster.");
  function add(name: string, id: string) {
    const key = normalize(name);
    if (!key || !id || (byName.has(key) && byName.get(key) !== id)) {
      throw new Error(`Ambiguous Torvik team name: ${name}.`);
    }
    byName.set(key, id);
  }
  for (const team of teams) add(team.name, team.id);
  for (const [name, id] of Object.entries(aliases)) {
    if (ids.has(id)) add(name, id);
  }
  return byName;
}

// teamsheets.json has no season in its URL or body. Last-Modified dates the
// export, not the games. Reject a previous season or a rollback past the seed.
export function torvikModifiedAt(header: string | null, season: number, checkedAt: string, minimum?: string) {
  const time = Date.parse(header ?? "");
  if (!Number.isFinite(time) || time < Date.UTC(season - 1, 6, 1) || time >= Date.UTC(season, 6, 1)
      || time > Date.parse(checkedAt) + 5 * 60_000 || (minimum && time < Date.parse(minimum))) {
    throw new Error("Missing, stale or out-of-season Torvik team sheet timestamp.");
  }
  return new Date(time).toISOString();
}

type Ranks = Omit<CommitteeEntry, "average" | "resumeAverage" | "qualityAverage">;

function withAverages(ranks: Ranks): CommitteeEntry {
  const resume = ranks.kpi + ranks.sor + ranks.wab;
  const quality = ranks.bpi + ranks.kenpom + ranks.torvik;
  return {
    ...ranks,
    average: Number(((resume + quality) / 6).toFixed(2)),
    resumeAverage: Number((resume / 3).toFixed(2)),
    qualityAverage: Number((quality / 3).toFixed(2)),
  };
}

export function parseTorvikTeamSheets(payload: unknown, teams: readonly CommitteeTeam[]): Record<string, CommitteeEntry> {
  // The first element is the list. The second repeats the same rows keyed by
  // team name. Parse once and verify the column layout using both supplied means.
  if (!Array.isArray(payload) || !Array.isArray(payload[0]) || payload[0].length !== teams.length) {
    throw new Error("Incomplete Torvik team sheet coverage.");
  }
  const names = teamIndex(teams);
  const result: Record<string, CommitteeEntry> = {};
  const netRanks = new Set<number>();
  for (const row of payload[0]) {
    if (!Array.isArray(row) || row.length !== 10 || typeof row[0] !== "string") {
      throw new Error("Unexpected Torvik team sheet layout.");
    }
    const [name, net, kpi, sor, resume, bpi, kenpom, torvik, quality, wab] = row;
    const id = names.get(normalize(name));
    if (!id || Object.hasOwn(result, id)) throw new Error(`Unknown or duplicate Torvik team: ${name}.`);
    const ranks = { net, kpi, bpi, sor, kenpom, torvik, wab };
    if (Object.values(ranks).some(value => !Number.isInteger(value) || value < 1 || value > teams.length)) {
      throw new Error(`Invalid Torvik team sheet rank for ${name}.`);
    }
    if (netRanks.has(net)) throw new Error(`Repeated Torvik NET rank ${net}.`);
    netRanks.add(net);
    if (!Number.isFinite(resume) || !Number.isFinite(quality)
        || Math.abs((kpi + sor + wab) / 3 - resume) > 0.005
        || Math.abs((bpi + kenpom + torvik) / 3 - quality) > 0.005) {
      throw new Error(`Inconsistent Torvik team sheet averages for ${name}.`);
    }
    result[id] = withAverages(ranks);
  }
  return result;
}

// Keep NET with its quadrant records and WAB rank with its signed value if
// the two feeds publish at different times. Never change the cached ranks.
export function withNcaaRanks(row: CommitteeEntry, ncaa: Team["ncaaSheet"], season: number): CommitteeEntry {
  if (!ncaa || ncaa.season !== season || (row.net === ncaa.netRank && row.wab === ncaa.wabRank)) return row;
  return withAverages({ ...row, net: ncaa.netRank, wab: ncaa.wabRank });
}
