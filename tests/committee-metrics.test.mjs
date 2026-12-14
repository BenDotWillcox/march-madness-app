import assert from "node:assert/strict";
import { test } from "node:test";
import XLSX from "xlsx";
import { assertCommitteeSeason, committeeFingerprint, parseCommitteeWorkbook, withSeasonRanks } from "../src/lib/committee/parse.ts";

const headers = "Team,NET,KPI,BPI,SOR,KenPom,Torvik,WAB,Average,,Resume Metric Average,Quality Metric Average";
const florida = "Miami,1,2,1,2,1,1,1,1.33,,1.67,1";
const ohio = "Miami University,2,1,2,2,2,2,2,1.83,,1.67,2";
const roster = [{ id: "miami-oh", name: "Miami (OH)" }, { id: "miami-fl", name: "Miami (FL)" }];
const source = rows => [headers, ...rows].join("\r\n");

function load(combined, otherTabs = {}) {
  const workbook = XLSX.utils.book_new();
  for (const [name, text] of Object.entries({ "Combined Analytics": combined, ...otherTabs })) {
    const sheet = XLSX.utils.aoa_to_sheet(text.split(/\r?\n/).map(row => row.split(",")));
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  }
  return parseCommitteeWorkbook(XLSX.write(workbook, { type: "array", bookType: "xlsx" }), roster, 2027);
}

test("the exported workbook itself must identify the intended season", () => {
  assertCommitteeSeason('attachment; filename="2026-2027NCAABracketology-CombinedAnalytics.csv"', 2027);
  assertCommitteeSeason("attachment; filename*=UTF-8''2026%E2%80%9327%20NCAA%20Bracketology.csv", 2027);
  for (const header of [null, 'attachment; filename="data.csv"', 'attachment; filename="2027-2028 NCAA.csv"',
    'attachment; filename="2026-20270.csv"', "attachment; filename=\"2026-2027.csv\"; filename*=UTF-8''2027-2028.csv"]) {
    assert.throws(() => assertCommitteeSeason(header, 2027));
  }
});

test("committee ranks keep source ties, distinguish the two Miamis and preserve the supplied decimal averages", () => {
  const { byTeamId: rows, gamesThrough, conferenceIds } = load(source([florida, ohio]));
  assert.equal(gamesThrough, undefined);
  assert.deepEqual(conferenceIds, []);
  assert.deepEqual(rows["miami-fl"], {
    net: 1, kpi: 2, bpi: 1, sor: 2, kenpom: 1, torvik: 1, wab: 1, average: 1.33, resumeAverage: 1.67, qualityAverage: 1,
  });
  assert.equal(rows["miami-oh"].net, 2);
  assert.equal(rows["miami-oh"].sor, rows["miami-fl"].sor);
});

test("reordering rows keeps the first-observation key while changing any ranking changes it", () => {
  const fingerprint = rows => committeeFingerprint(load(source(rows)).byTeamId);
  const baseline = fingerprint([florida, ohio]);
  assert.equal(fingerprint([ohio, florida]), baseline);
  assert.notEqual(fingerprint([florida, ohio.replace("1.83", "1.84")]), baseline);
});

test("partial tables, formula errors, duplicate schools and changed headers cannot replace a complete committee snapshot", () => {
  for (const invalid of [
    source([florida]), source([florida, florida]), source([florida, ohio.replace("Miami University", "Unknown")]),
    source([florida, ohio.replace("2,1,2", "2,,2")]), source([florida, ohio.replace("1.83", "#DIV/0!")]),
    source([florida, ohio.replace("2,1,2", "1,1,2")]), source([florida, ohio]).replace("KenPom", "KPI"),
    source([florida, ohio.replace("2,1,2", "2,1.5,2")]), source([florida, ohio.replace("2,1,2", "2,3,2")]),
  ]) assert.throws(() => load(invalid));
});

const dated = (date, rows = [florida, ohio]) => `Updated through games on ${date}\n${source(rows)}`;

test("A1 identifies games through the correct season year independently of the check date", () => {
  for (const [label, date] of [["12/13", "2026-12-13"], ["1/4", "2027-01-04"], ["03/14/27", "2027-03-14"], ["11/8/2026", "2026-11-08"]]) {
    const snapshot = load(dated(label), { MAC: source(["Bad,0"]) });
    assert.equal(snapshot.gamesThrough, date);
    assert.deepEqual(snapshot.conferenceIds, []);
    assert.equal(snapshot.byTeamId["miami-fl"].average, 1.33);
  }
  for (const bad of ["2/29", "12/40", "12/13/2025", "unknown"]) assert.throws(() => load(dated(bad)), /A1/);
});

test("partial dated Combined takes priority, NCAA-only sheets are skipped and conference lookups are replaced outside the cache", () => {
  const conference = "Miami University,#N/A,1,2,2,2,1,#N/A,#N/A,,#N/A,1.67";
  const snapshot = load(dated("12/13", [florida]), {
    Sheet71: "Team,Conference,NET Rank,WABRk\nMiami,ACC,1,1\nMiami University,MAC,2,2",
    ACC: source([florida.replace("1,2,1", "2,1,1"), "Averages,0"]),
    MAC: source([conference, "Averages,#N/A"]),
  });
  assert.deepEqual(snapshot.conferenceIds, ["miami-oh"]);
  assert.equal(snapshot.byTeamId["miami-fl"].kpi, 2);
  const row = snapshot.byTeamId["miami-oh"];
  const feeds = { ncaaSheet: { season: 2027, netRank: 2, wabRank: 2 }, torvik: { season: 2027, rank: 2 } };
  assert.deepEqual(withSeasonRanks(row, feeds, 2027), {
    net: 2, kpi: 1, bpi: 2, sor: 2, kenpom: 2, torvik: 2, wab: 2, average: 1.83, resumeAverage: 1.67, qualityAverage: 2,
  });
  assert.equal(row.net, null);
  assert.equal(row.torvik, null);
  assert.equal(withSeasonRanks(row, feeds, 2028).average, null);
  assert.equal(withSeasonRanks(row, { torvik: feeds.torvik }, 2027).qualityAverage, 2);
  assert.equal(withSeasonRanks(row, { ncaaSheet: feeds.ncaaSheet }, 2027).resumeAverage, 1.67);
});

test("a bad or incomplete workbook cannot replace the last validated coverage", () => {
  const partial = dated("12/13", [florida]);
  assert.throws(() => load(partial), /coverage/);
  assert.throws(() => load(partial, { MAC: source([ohio, ohio]) }), /duplicate/);
  assert.throws(() => load(partial, { MAC: source([ohio.replace("2,1,2", "2,#N/A,2")]) }), /kpi/);
  assert.throws(() => load(dated("12/13", []), { MAC: source([ohio, florida]) }), /Empty/);
});
