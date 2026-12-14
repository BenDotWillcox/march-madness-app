import { createHash } from "node:crypto";
import * as XLSX from "xlsx";
import { ncaaAliases } from "../../../scripts/lib/ncaa-team-sheet.mjs";
import type { Team } from "../schema/team";
import type { CommitteeEntry, CommitteeTeam, CommitteeWorkbook } from "./types";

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
  "Cal Baptist": "california-baptist",
  "Charleston": "college-of-charleston",
  "Connecticut": "uconn",
  "Grambling State": "grambling",
  "Loyola (MD)": "loyola-maryland",
  "Miami": "miami-fl",
  "Miami University": "miami-oh",
  "Prairie View A&M": "prairie-view",
  "Saint Mary's": "saint-marys-ca",
  "SEMO": "southeast-missouri-st",
  "South Florida": "south-fla",
  "St. John's": "st-johns-ny",
  "St. Thomas": "st-thomas-mn",
  "UNC Ashevillle": "unc-asheville",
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
  for (const [name, id] of Object.entries({ ...ncaaAliases, ...aliases })) {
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

function gamesThrough(label: string, season: number) {
  // The season is named for the tournament year, so Dec and Jan span two years.
  const match = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/.exec(label);
  if (!match) throw new Error("Invalid Combined Analytics date in A1.");
  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = month >= 7 ? season - 1 : season;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day ||
      (match[3] && ![String(year), String(year).slice(-2)].includes(match[3]))) {
    throw new Error("Invalid or out-of-season Combined Analytics date in A1.");
  }
  return date.toISOString().slice(0, 10);
}

function columnsFor(headers: string[]) {
  const normalizedHeaders = headers.map(value => value.trim().toLowerCase());
  function column(name: string) {
    const key = name.toLowerCase();
    const index = normalizedHeaders.indexOf(key);
    if (index < 0 || index !== normalizedHeaders.lastIndexOf(key)) throw new Error(`Invalid committee column: ${name}.`);
    return index;
  }
  return {
    team: column("Team"),
    net: column("NET"), kpi: column("KPI"), bpi: column("BPI"), sor: column("SOR"),
    kenpom: column("KenPom"), torvik: column("Torvik"), wab: column("WAB"), average: column("Average"),
    resumeAverage: column("Resume Metric Average"), qualityAverage: column("Quality Metric Average"),
  };
}

export function parseCommitteeWorkbook(data: ArrayBuffer, teams: readonly CommitteeTeam[], season: number): CommitteeWorkbook {
  const workbook = XLSX.read(data, { type: "array", sheetRows: 800, cellHTML: false });
  const combined = "Combined Analytics";
  const names = teamIndex(teams);
  const result: CommitteeWorkbook = { byTeamId: {}, conferenceIds: [] };
  const { byTeamId, conferenceIds } = result;
  const netRanks = new Set<number>();

  function rowsOf(sheet: string) {
    return XLSX.utils.sheet_to_json<string[]>(workbook.Sheets[sheet], {
      header: 1, raw: false, blankrows: false, defval: "",
    });
  }

  function addRows(headers: string[], rows: string[][], conference: boolean) {
    const columns = columnsFor(headers);
    for (const row of rows) {
      const name = row[columns.team]?.trim() ?? "";
      if (conference && /^averages?$/i.test(name)) continue;
      const id = names.get(normalize(name));
      // Conference tabs also list the teams already covered by Combined.
      if (conference && id && byTeamId[id]?.net != null) continue;
      if (!id || Object.hasOwn(byTeamId, id)) throw new Error(`Unknown or duplicate committee team: ${name}.`);
      function read(key: keyof CommitteeEntry, rank = true) {
        const raw = row[columns[key]]?.trim() ?? "";
        const value = Number(raw);
        if (!/^\d+(?:\.\d+)?$/.test(raw) || value < 1 || value > teams.length || (rank && !Number.isInteger(value))) {
          throw new Error(`Invalid committee ${key} for ${name}.`);
        }
        return value;
      }
      const ranks = { kpi: read("kpi"), bpi: read("bpi"), sor: read("sor"), kenpom: read("kenpom") };
      if (conference) {
        // Some conference tabs contain broken lookups and old, static NET/WAB
        // and Torvik ranks. Resolve those from the season feeds after caching.
        conferenceIds.push(id);
        byTeamId[id] = { ...ranks, net: null, wab: null, torvik: null, average: null, resumeAverage: null, qualityAverage: null };
        continue;
      }
      const net = read("net");
      if (netRanks.has(net)) throw new Error(`Repeated committee NET rank ${net}.`);
      netRanks.add(net);
      byTeamId[id] = {
        ...ranks, net, torvik: read("torvik"), wab: read("wab"),
        average: read("average", false), resumeAverage: read("resumeAverage", false), qualityAverage: read("qualityAverage", false),
      };
    }
  }

  if (!workbook.Sheets[combined]) throw new Error("Missing Combined Analytics tab.");
  const main = rowsOf(combined);
  if (!main[0]?.some(h => h.trim().toLowerCase() === "team")) {
    result.gamesThrough = gamesThrough(main.shift()?.[0] ?? "", season);
  }
  if (main.length < 2) throw new Error("Empty Combined Analytics tab.");
  addRows(main[0], main.slice(1), false);
  if (netRanks.size < teams.length && result.gamesThrough) {
    for (const sheet of workbook.SheetNames) {
      if (sheet === combined) continue;
      const [headers, ...rows] = rowsOf(sheet);
      // Skip NCAA-only sheets (currently Sheet71) and conference summaries.
      const fields = headers?.map(h => h.trim().toLowerCase());
      if (!fields?.includes("team") || !fields.includes("kenpom")) continue;
      addRows(headers, rows, true);
    }
  }
  if (Object.keys(byTeamId).length !== teams.length) throw new Error("Incomplete committee team coverage.");
  return result;
}

function mean(...values: (number | null)[]) {
  if (values.includes(null)) return null;
  return Number((values.reduce<number>((sum, n) => sum + (n ?? 0), 0) / values.length).toFixed(2));
}

export function withSeasonRanks(row: CommitteeEntry, team: Pick<Team, "ncaaSheet" | "torvik">, season: number): CommitteeEntry {
  const ncaa = team.ncaaSheet?.season === season ? team.ncaaSheet : undefined;
  const torvik = team.torvik?.season === season ? team.torvik.rank : null;
  const wab = ncaa?.wabRank ?? null;
  const resume = [row.kpi, row.sor, wab];
  const quality = [row.bpi, row.kenpom, torvik];
  return {
    ...row, net: ncaa?.netRank ?? null, wab, torvik,
    average: mean(...resume, ...quality), resumeAverage: mean(...resume), qualityAverage: mean(...quality),
  };
}
