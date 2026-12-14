import * as XLSX from "xlsx";

// Map NCAA export labels to existing app IDs. Schools with the same name after
// punctuation and case normalization match directly against the active roster.
export const ncaaAliases = {
  "A&M-Corpus Christi": "texas-am-corpus-christi",
  "Alcorn": "alcorn-st",
  "App State": "appalachian-st",
  "Ark.-Pine Bluff": "arkansas-pine-bluff",
  "Army West Point": "army",
  "Boston U.": "boston-university",
  "CSU Bakersfield": "cal-st-bakersfield",
  "CSUN": "cal-st-northridge",
  "Central Ark.": "central-arkansas",
  "Central Conn. St.": "central-connecticut",
  "Central Mich.": "central-michigan",
  "Charleston So.": "charleston-southern",
  "Col. of Charleston": "college-of-charleston",
  "ETSU": "east-tennessee-st",
  "Eastern Ill.": "eastern-illinois",
  "Eastern Ky.": "eastern-kentucky",
  "Eastern Mich.": "eastern-michigan",
  "Eastern Wash.": "eastern-washington",
  "FDU": "fairleigh-dickinson",
  "FGCU": "florida-gulf-coast",
  "FIU": "florida-international",
  "Fla. Atlantic": "florida-atlantic",
  "Ga. Southern": "georgia-southern",
  "Kansas City": "umkc",
  "LMU (CA)": "loyola-marymount",
  "LSU New Orleans": "new-orleans",
  "Lamar University": "lamar",
  "Little Rock": "arkansas-little-rock",
  "McNeese": "mcneese-st",
  "Middle Tenn.": "middle-tennessee",
  "Mississippi Val.": "mississippi-valley-st",
  "N.C. A&T": "north-carolina-at",
  "N.C. Central": "north-carolina-central",
  "NC State": "nc-st",
  "NIU": "northern-illinois",
  "Nicholls": "nicholls-st",
  "North Ala.": "north-alabama",
  "Northern Ariz.": "northern-arizona",
  "Northern Colo.": "northern-colorado",
  "Northern Ky.": "northern-kentucky",
  "Queens (NC)": "queens",
  "SFA": "stephen-f-austin",
  "SIUE": "siu-edwardsville",
  "Sam Houston": "sam-houston-st",
  "Seattle U": "seattle",
  "Southeast Mo. St.": "southeast-missouri-st",
  "Southeastern La.": "southeastern-louisiana",
  "Southern California": "usc",
  "Southern Ill.": "southern-illinois",
  "Southern Ind.": "southern-indiana",
  "Southern Miss.": "southern-mississippi",
  "Southern U.": "southern",
  "UAlbany": "albany",
  "UIC": "illinois-chicago",
  "UIW": "incarnate-word",
  "ULM": "louisiana-monroe",
  "UMES": "maryland-eastern-shore",
  "UNCW": "unc-wilmington",
  "UNI": "northern-iowa",
  "USC Upstate": "usc-upst",
  "UT Martin": "tennessee-martin",
  "UTRGV": "texas-rio-grande-valley",
  "West Ga.": "west-georgia",
  "Western Caro.": "western-carolina",
  "Western Ill.": "western-illinois",
  "Western Ky.": "western-kentucky",
  "Western Mich.": "western-michigan",
};

const quadrants = [1, 2, 3, 4];
const required = ["Team", "NET Rank", "WABRk", "WAB", ...quadrants.map(q => `Q${q}`)];

function teamKey(name) {
  return name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function rosterIndex(roster) {
  const ids = new Set();
  const byName = new Map();
  function addName(name, id) {
    const key = teamKey(name);
    if (!key || (byName.has(key) && byName.get(key) !== id)) {
      throw new Error(`Ambiguous roster name or NCAA alias: ${name}`);
    }
    byName.set(key, id);
  }
  if (!roster.length) throw new Error("The active season roster is empty.");
  for (const { id, name } of roster) {
    if (!id || !name || ids.has(id)) throw new Error(`Invalid or duplicate roster team: ${id}`);
    ids.add(id);
    addName(name, id);
  }
  for (const [name, id] of Object.entries(ncaaAliases)) {
    if (ids.has(id)) addName(name, id);
  }
  return byName;
}

function findTeamTable(workbook) {
  let table;
  for (const name of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, range: 0, raw: true });
    for (const [index, row] of rows.entries()) {
      const header = row.map(cell => typeof cell === "string" ? cell.trim().toLowerCase() : "");
      if (!required.every(field => header.includes(field.toLowerCase()))) continue;
      if (table) throw new Error("Multiple NCAA team tables found. Use a single snapshot.");
      const columns = {};
      for (const field of required) {
        const key = field.toLowerCase();
        columns[field] = header.indexOf(key);
        if (columns[field] !== header.lastIndexOf(key)) throw new Error(`Duplicate column: ${field}`);
      }
      table = { rows: rows.slice(index + 1), firstRow: index + 2, columns };
    }
  }
  if (!table) throw new Error(`No NCAA team table found. Required columns: ${required.join(", ")}.`);
  return table;
}

function numberCell(value, field, sourceRow) {
  const decimal = typeof value === "string" && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim());
  const number = decimal ? Number(value.trim()) : value;
  if (!Number.isFinite(number)) throw new Error(`Row ${sourceRow}: invalid or missing ${field}.`);
  return number;
}

function rankCell(value, field, sourceRow, teamCount) {
  const rank = numberCell(value, field, sourceRow);
  if (!Number.isInteger(rank) || rank < 1 || rank > teamCount) {
    throw new Error(`Row ${sourceRow}: ${field} must be a rank from 1 to ${teamCount}.`);
  }
  return rank;
}

export function parseNcaaSheet(buffer, roster) {
  const teams = rosterIndex(roster);
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const { rows, firstRow, columns } = findTeamTable(workbook);
  const seenTeams = new Set();
  const seenRanks = new Set();
  const results = [];
  for (const [index, row] of rows.entries()) {
    if (!row.some(cell => cell != null && cell !== "")) continue;
    const sourceRow = firstRow + index;
    const name = row[columns.Team];
    const teamId = typeof name === "string" && teams.get(teamKey(name));
    if (!teamId) throw new Error(`Row ${sourceRow}: unmatched NCAA team "${name ?? ""}".`);
    if (seenTeams.has(teamId)) throw new Error(`Row ${sourceRow}: duplicate team ${teamId}.`);
    const netRank = rankCell(row[columns["NET Rank"]], "NET Rank", sourceRow, roster.length);
    if (seenRanks.has(netRank)) throw new Error(`Row ${sourceRow}: duplicate NET rank ${netRank}.`);
    seenTeams.add(teamId);
    seenRanks.add(netRank);
    const wabRank = rankCell(row[columns.WABRk], "WABRk", sourceRow, roster.length);
    const wab = numberCell(row[columns.WAB], "WAB", sourceRow);
    const result = { teamId, netRank, wabRank, wab };
    for (const q of quadrants) {
      const value = row[columns[`Q${q}`]];
      const record = typeof value === "string" && /^(\d+)\s*[-–]\s*(\d+)$/.exec(value.trim());
      if (!record || !record.slice(1).map(Number).every(Number.isSafeInteger)) {
        throw new Error(`Row ${sourceRow}: invalid or missing Q${q} record for ${name}.`);
      }
      result[`q${q}Wins`] = Number(record[1]);
      result[`q${q}Losses`] = Number(record[2]);
    }
    results.push(result);
  }
  const missing = roster.filter(team => !seenTeams.has(team.id));
  if (missing.length) throw new Error(`Missing active teams: ${missing.map(team => team.name).join(", ")}.`);
  // The published WAB values are rounded. Equal values can have different
  // published ranks, so keep those ranks exactly as supplied.
  const byWabRank = [...results].sort((a, b) => a.wabRank - b.wabRank);
  for (let i = 1; i < byWabRank.length; i++) {
    const previous = byWabRank[i - 1], current = byWabRank[i];
    if (previous.wab < current.wab || (previous.wabRank === current.wabRank && previous.wab !== current.wab)) {
      throw new Error(`WAB values and published ranks disagree for ${previous.teamId} and ${current.teamId}.`);
    }
  }
  return results.sort((a, b) => a.netRank - b.netRank);
}
