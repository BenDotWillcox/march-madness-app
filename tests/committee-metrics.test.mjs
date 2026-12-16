import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { parseTorvikTeamSheets, torvikModifiedAt, withNcaaRanks } from "../src/lib/committee/parse.ts";

const roster = [
  { id: "uconn", name: "UConn" },
  { id: "ole-miss", name: "Ole Miss" },
  { id: "miami-fl", name: "Miami (FL)" },
  { id: "miami-oh", name: "Miami (OH)" },
  { id: "st-johns-ny", name: "St. John's (NY)" },
  { id: "texas-am-corpus-christi", name: "Texas A&M-Corpus Christi" },
  { id: "duke", name: "Duke" },
];
const names = ["Connecticut", "Mississippi", "Miami FL", "Miami OH", "St. John's", "Texas A&M Corpus Chris", "Duke"];
// NET, KPI, SOR, résumé, BPI, KenPom, T-Rank, quality, WAB rank.
// Keep every field in the first row distinct, with a legitimate SOR tie later.
const rows = names.map((name, i) => {
  const [net, kpi, sor, bpi, kenpom, torvik, wab] = [1, 2, 3, 4, 5, 6, 7].map(n => (n - 1 + i) % 7 + 1);
  const actualSor = i === 1 ? 3 : sor;
  return [name, net, kpi, actualSor, (kpi + actualSor + wab) / 3, bpi, kenpom, torvik, (bpi + kenpom + torvik) / 3, wab];
});
const parse = data => parseTorvikTeamSheets([data, Object.fromEntries(data.map(row => [row[0], row]))], roster);

test("Torvik rows map by team ID, with correct rank columns, source ties and six-rank averages", () => {
  const result = parse([...rows].reverse());
  assert.deepEqual(result.uconn, {
    net: 1, kpi: 2, sor: 3, bpi: 4, kenpom: 5, torvik: 6, wab: 7,
    resumeAverage: 4, qualityAverage: 5, average: 4.5,
  });
  assert.equal(result["ole-miss"].sor, 3);
  assert.equal(result["miami-fl"].net, 3);
  assert.equal(result["miami-oh"].net, 4);
  assert.equal(result["st-johns-ny"].net, 5);
  assert.equal(result["texas-am-corpus-christi"].net, 6);
  assert.equal(result["ole-miss"].resumeAverage, 2.33);
  assert.deepEqual(result, parse(rows));
});

test("malformed, truncated, ambiguous or mislabeled feeds cannot replace a validated snapshot", () => {
  for (const input of [null, {}, [], rows, "<html>error</html>"]) {
    assert.throws(() => parseTorvikTeamSheets(input, roster));
  }
  assert.throws(() => parse(rows.slice(1)), /coverage/);
  assert.throws(() => parse([rows[0].slice(0, 9), ...rows.slice(1)]), /layout/);
  assert.throws(() => parseTorvikTeamSheets([rows], [...roster.slice(0, -1), roster[0]]), /roster/);
  assert.throws(() => parseTorvikTeamSheets([rows], [{ ...roster[0], name: "Duke" }, ...roster.slice(1)]), /Ambiguous/);
  for (const [index, value] of [[0, "New team"], [0, "Ole Miss"], [1, 2], [1, 0], [2, 1.5], [3, null],
    [4, 2], [5, "4"], [6, 8], [7, Infinity], [8, null], [8, 4], [9, -1]]) {
    const changed = [...rows[0]];
    changed[index] = value;
    assert.throws(() => parse([changed, ...rows.slice(1)]));
  }
});

test("NCAA rank corrections track signed WAB and quads without changing Torvik's cached ranks", () => {
  const row = parse(rows).uconn;
  const ncaa = { season: 2027, netRank: 6, wabRank: 2, wab: -0.37 };
  const adjusted = withNcaaRanks(row, ncaa, 2027);
  assert.deepEqual(adjusted, { ...row, net: 6, wab: 2, average: 3.67, resumeAverage: 2.33 });
  assert.equal(row.wab, 7);
  assert.equal(withNcaaRanks(row, ncaa, 2026), row);
  assert.equal(withNcaaRanks(row, undefined, 2027), row);
  assert.equal(withNcaaRanks(row, { ...ncaa, netRank: 1, wabRank: 7 }, 2027), row);
});

test("Torvik Last-Modified identifies the file date across the season boundary and prevents stale rollbacks", () => {
  const checkedAt = "2027-01-07T09:00:00.000Z";
  const minimum = "2026-12-16T13:58:03.000Z";
  const date = stamp => torvikModifiedAt(stamp, 2027, checkedAt, minimum);
  assert.equal(date("Wed, 16 Dec 2026 13:58:03 GMT"), minimum);
  assert.equal(date("Thu, 07 Jan 2027 08:00:00 GMT"), "2027-01-07T08:00:00.000Z");
  for (const bad of [null, "", "invalid", "2026-12-15", "2027-01-08", "2027-12-09"]) assert.throws(() => date(bad));
  assert.throws(() => torvikModifiedAt("2025-12-16", 2027, checkedAt));
});

test("the saved Torvik fallback covers all teams and preserves both average formulas", () => {
  const seed = JSON.parse(readFileSync(new URL("../src/lib/committee/2027.json", import.meta.url), "utf8"));
  assert.equal(torvikModifiedAt(seed.modifiedAt, 2027, seed.checkedAt), seed.modifiedAt);
  const data = Object.values(seed.byTeamId);
  assert.equal(data.length, 365);
  assert.equal(new Set(data.map(r => r.net)).size, data.length);
  for (const row of data) {
    const resume = row.wab + row.sor + row.kpi;
    const quality = row.kenpom + row.bpi + row.torvik;
    assert.equal(row.resumeAverage, Number((resume / 3).toFixed(2)));
    assert.equal(row.qualityAverage, Number((quality / 3).toFixed(2)));
    assert.equal(row.average, Number(((quality + resume) / 6).toFixed(2)));
  }
});
