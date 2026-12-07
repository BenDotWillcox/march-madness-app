import assert from "node:assert/strict";
import { test } from "node:test";
import { assertCommitteeSeason, committeeFingerprint, parseCommitteeCsv } from "../src/lib/committee/parse.ts";

const headers = "Team,NET,KPI,BPI,SOR,KenPom,Torvik,WAB,Average,,Resume Metric Average,Quality Metric Average";
const florida = "Miami,1,2,1,2,1,1,1,1.33,,1.67,1";
const ohio = "Miami University,2,1,2,2,2,2,2,1.83,,1.67,2";
const roster = [{ id: "miami-oh", name: "Miami (OH)" }, { id: "miami-fl", name: "Miami (FL)" }];
const source = rows => [headers, ...rows].join("\r\n");

test("the exported workbook itself must identify the intended season", () => {
  assertCommitteeSeason('attachment; filename="2026-2027NCAABracketology-CombinedAnalytics.csv"', 2027);
  assertCommitteeSeason("attachment; filename*=UTF-8''2026%E2%80%9327%20NCAA%20Bracketology.csv", 2027);
  for (const header of [null, 'attachment; filename="data.csv"', 'attachment; filename="2027-2028 NCAA.csv"',
    'attachment; filename="2026-20270.csv"', "attachment; filename=\"2026-2027.csv\"; filename*=UTF-8''2027-2028.csv"]) {
    assert.throws(() => assertCommitteeSeason(header, 2027));
  }
});

test("committee ranks keep source ties, distinguish the two Miamis and preserve the supplied decimal averages", () => {
  const rows = parseCommitteeCsv(source([florida, ohio]), roster);
  assert.deepEqual(rows["miami-fl"], {
    net: 1, kpi: 2, bpi: 1, sor: 2, kenpom: 1, torvik: 1, wab: 1, average: 1.33, resumeAverage: 1.67, qualityAverage: 1,
  });
  assert.equal(rows["miami-oh"].net, 2);
  assert.equal(rows["miami-oh"].sor, rows["miami-fl"].sor);
});

test("reordering rows keeps the first-observation key while changing any ranking changes it", () => {
  const baseline = committeeFingerprint(parseCommitteeCsv(source([florida, ohio]), roster));
  assert.equal(committeeFingerprint(parseCommitteeCsv(source([ohio, florida]), roster)), baseline);
  assert.notEqual(committeeFingerprint(parseCommitteeCsv(source([florida, ohio.replace("1.83", "1.84")]), roster)), baseline);
});

test("partial tables, formula errors, duplicate schools and changed headers cannot replace a complete committee snapshot", () => {
  for (const invalid of [
    source([florida]), source([florida, florida]), source([florida, ohio.replace("Miami University", "Unknown")]),
    source([florida, ohio.replace("2,1,2", "2,,2")]), source([florida, ohio.replace("1.83", "#DIV/0!")]),
    source([florida, ohio.replace("2,1,2", "1,1,2")]), source([florida, ohio]).replace("KenPom", "KPI"),
    source([florida, ohio.replace("2,1,2", "2,1.5,2")]), source([florida, ohio.replace("2,1,2", "2,3,2")]),
  ]) assert.throws(() => parseCommitteeCsv(invalid, roster));
});
