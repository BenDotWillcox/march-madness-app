import { createHash } from "node:crypto";
import Papa from "papaparse";
import type { CommitteeEntry, CommitteeTeam } from "./types";

export function assertCommitteeSeason(disposition: string | null, season: number) {
  const header = disposition ?? "";
  const encoded = /;\s*filename\*=UTF-8''([^;]+)/i.exec(header);
  const filename = encoded ? decodeURIComponent(encoded[1].trim()) : /;\s*filename="([^"]+)"/i.exec(header)?.[1];
  const years = /^(\d{4})\s*[-–—/]\s*(\d{4}|\d{2})(?!\d)/u.exec(filename ?? "");
  if (!years || Number(years[1]) !== season - 1 || ![String(season), String(season).slice(-2)].includes(years[2])) {
    throw new Error(`The committee workbook filename does not identify the ${season - 1}–${season} season.`);
  }
}

// These are source-specific names; Miami and Miami University are distinct teams.
const aliases: Record<string, string> = {
  "App State": "appalachian-st",
  "Boston U": "boston-university",
  "Cal Baptist": "california-baptist",
  "Charleston": "college-of-charleston",
  "Connecticut": "uconn",
  "CSUN": "cal-st-northridge",
  "ETSU": "east-tennessee-st",
  "Grambling State": "grambling",
  "Kansas City": "umkc",
  "Little Rock": "arkansas-little-rock",
  "Loyola (MD)": "loyola-maryland",
  "LSU- New Orleans": "new-orleans",
  "McNeese": "mcneese-st",
  "Miami": "miami-fl",
  "Miami University": "miami-oh",
  "Nicholls": "nicholls-st",
  "Prairie View A&M": "prairie-view",
  "Saint Mary's": "saint-marys-ca",
  "Sam Houston": "sam-houston-st",
  "SEMO": "southeast-missouri-st",
  "SIUE": "siu-edwardsville",
  "South Florida": "south-fla",
  "Southern Miss": "southern-mississippi",
  "St. John's": "st-johns-ny",
  "St. Thomas": "st-thomas-mn",
  "UAlbany": "albany",
  "UIC": "illinois-chicago",
  "UNC Ashevillle": "unc-asheville",
  "USC Upstate": "usc-upst",
  "UT Martin": "tennessee-martin",
  "UTRGV": "texas-rio-grande-valley",
};

function normalize(name: string) {
  return name.normalize("NFKD").toLowerCase().replace(/\bstate\b/g, "st").replace(/[^a-z0-9]/g, "");
}

function teamIndex(teams: readonly CommitteeTeam[]) {
  const byName = new Map<string, string>();
  const ids = new Set(teams.map(team => team.id));
  if (!teams.length || ids.size !== teams.length) throw new Error("Invalid committee roster.");
  function add(name: string, id: string) {
    const key = normalize(name);
    if (!key || !id || (byName.has(key) && byName.get(key) !== id)) {
      throw new Error(`Ambiguous committee team name: ${name}.`);
    }
    byName.set(key, id);
  }
  for (const team of teams) add(team.name, team.id);
  for (const [name, id] of Object.entries(aliases)) {
    if (ids.has(id)) add(name, id);
  }
  return byName;
}

export function committeeFingerprint(byTeamId: Record<string, CommitteeEntry>) {
  const rows = Object.keys(byTeamId).sort().map(id => {
    const row = byTeamId[id];
    return [id, row.net, row.kpi, row.bpi, row.sor, row.kenpom, row.torvik, row.wab,
      row.average, row.resumeAverage, row.qualityAverage];
  });
  return createHash("sha256").update(JSON.stringify(rows)).digest("hex");
}

export function parseCommitteeCsv(csv: string, teams: readonly CommitteeTeam[]): Record<string, CommitteeEntry> {
  const { data, errors } = Papa.parse<string[]>(csv, { skipEmptyLines: "greedy" });
  if (errors.length) throw new Error("Malformed committee CSV.");
  const [headers, ...rows] = data;
  if (!headers || rows.length !== teams.length) throw new Error("Incomplete committee team coverage.");
  const names = teamIndex(teams);
  const normalizedHeaders = headers.map(value => value.trim().toLowerCase());
  function column(name: string) {
    const key = name.toLowerCase();
    const index = normalizedHeaders.indexOf(key);
    if (index < 0 || index !== normalizedHeaders.lastIndexOf(key)) throw new Error(`Invalid committee column: ${name}.`);
    return index;
  }
  const teamColumn = column("Team");
  const columns = {
    net: column("NET"), kpi: column("KPI"), bpi: column("BPI"), sor: column("SOR"),
    kenpom: column("KenPom"), torvik: column("Torvik"), wab: column("WAB"), average: column("Average"),
    resumeAverage: column("Resume Metric Average"), qualityAverage: column("Quality Metric Average"),
  };
  const byTeamId: Record<string, CommitteeEntry> = {};
  const netRanks = new Set<number>();
  for (const row of rows) {
    const name = row[teamColumn] ?? "";
    const id = names.get(normalize(name));
    if (!id || Object.hasOwn(byTeamId, id)) throw new Error(`Unknown or duplicate committee team: ${name}.`);
    function read(key: keyof CommitteeEntry, rank: boolean) {
      const raw = row[columns[key]]?.trim() ?? "";
      const value = Number(raw);
      if (!/^\d+(?:\.\d+)?$/.test(raw) || value < 1 || value > teams.length || (rank && !Number.isInteger(value))) {
        throw new Error(`Invalid committee ${key} for ${name}.`);
      }
      return value;
    }
    const net = read("net", true);
    if (netRanks.has(net)) throw new Error(`Repeated committee NET rank ${net}.`);
    netRanks.add(net);
    byTeamId[id] = {
      net, kpi: read("kpi", true), bpi: read("bpi", true), sor: read("sor", true),
      kenpom: read("kenpom", true), torvik: read("torvik", true), wab: read("wab", true),
      average: read("average", false), resumeAverage: read("resumeAverage", false), qualityAverage: read("qualityAverage", false),
    };
  }
  return byTeamId;
}
