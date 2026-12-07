import assert from "node:assert/strict";
import { test } from "node:test";
import XLSX from "xlsx";
import { parseNcaaSheet } from "../scripts/lib/ncaa-team-sheet.mjs";

const roster = [
  { id: "new-orleans", name: "New Orleans" },
  { id: "west-florida", name: "West Florida" },
];
// Reordered columns include the two nonconference metrics as decoys.
const columns = ["Team", "NCWABRk", "WAB", "Q2", "NET Rank", "WABRk", "NCWAB", "Q4", "Q3", "Q1"];
const source = [
  ["LSU New Orleans", 1, "-2.21", "1-2", 2, 2, 4.09, "5-0", "2-1", "0-0"],
  ["West Florida", 2, "+0.02", "0-0", 1, 1, -1.91, "2-2", "3-1", "1-3"],
];

function workbook(rows = source, headers = columns, repeat = false) {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([["Men's basketball"], [], headers, ...rows]);
  XLSX.utils.book_append_sheet(book, sheet, "Rankings");
  if (repeat) XLSX.utils.book_append_sheet(book, sheet, "Older rankings");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
}

function change(column, value) {
  const rows = source.map(row => [...row]);
  rows[0][columns.indexOf(column)] = value;
  return rows;
}

test("finds the titled table, resolves NCAA names to active IDs and reads full-schedule metrics and quadrants", () => {
  const rows = parseNcaaSheet(workbook(), roster);
  assert.deepEqual(rows, [
    { teamId: "west-florida", netRank: 1, wabRank: 1, wab: 0.02,
      q1Wins: 1, q1Losses: 3, q2Wins: 0, q2Losses: 0, q3Wins: 3, q3Losses: 1, q4Wins: 2, q4Losses: 2 },
    { teamId: "new-orleans", netRank: 2, wabRank: 2, wab: -2.21,
      q1Wins: 0, q1Losses: 0, q2Wins: 1, q2Losses: 2, q3Wins: 2, q3Losses: 1, q4Wins: 5, q4Losses: 0 },
  ]);
});

test("preserves published WAB ranks when displayed scores round alike or rank and score tie", () => {
  const rows = source.map(row => [...row]);
  for (const row of rows) row[columns.indexOf("WAB")] = 0;
  assert.deepEqual(parseNcaaSheet(workbook(rows), roster).map(r => r.wabRank), [1, 2]);
  rows[0][columns.indexOf("WABRk")] = 1;
  assert.deepEqual(parseNcaaSheet(workbook(rows), roster).map(r => [r.wabRank, r.wab]), [[1, 0], [1, 0]]);
  rows[0][columns.indexOf("WAB")] = -1;
  assert.throws(() => parseNcaaSheet(workbook(rows), roster), /WAB values and published ranks disagree/);
});

test("rejects incomplete snapshots, ambiguous tables, ambiguous aliases and duplicate columns", () => {
  assert.throws(() => parseNcaaSheet(workbook(source.slice(0, 1)), roster), /Missing active teams: West Florida/);
  assert.throws(() => parseNcaaSheet(workbook(), []), /roster is empty/);
  assert.throws(() => parseNcaaSheet(workbook(source, columns, true), roster), /Multiple NCAA team tables/);
  assert.throws(() => parseNcaaSheet(workbook([], [...columns, "WAB"]), roster), /Duplicate column: WAB/);
  assert.throws(() => parseNcaaSheet(workbook([], columns.filter(h => h !== "WABRk")), roster), /Required columns/);
  assert.throws(() => parseNcaaSheet(workbook(), [...roster, { id: "another", name: "LSU New Orleans" }]), /Ambiguous roster/);
});

test("rejects unrecognized schools, alias collisions in source rows, invalid ranks and malformed records", () => {
  const invalid = [
    ["Team", "New Team", /unmatched NCAA team/],
    ["Team", "West Florida", /duplicate team west-florida/],
    ["NET Rank", 1, /duplicate NET rank/],
    ["NET Rank", 2.2, /must be a rank/],
    ["WABRk", 0, /must be a rank/],
    ["WABRk", 3, /must be a rank/],
    ["WAB", null, /missing WAB/],
    ["WAB", "  ", /missing WAB/],
    ["WAB", false, /missing WAB/],
    ["WAB", "1.3 pts", /missing WAB/],
    ["Q1", undefined, /missing Q1 record/],
    ["Q3", "0", /missing Q3 record/],
    ["Q4", "2-1-0", /missing Q4 record/],
  ];
  for (const [header, value, reason] of invalid) {
    assert.throws(() => parseNcaaSheet(workbook(change(header, value)), roster), reason);
  }
});
