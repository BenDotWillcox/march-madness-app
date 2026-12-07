import assert from "node:assert/strict";
import test from "node:test";
import { currentBasketballSeason, formatWab, inDivisionOne, ncaaReportLabel, teamForSeason } from "../src/lib/metrics/team-season.ts";
import { createRatingBounds, gaugeValues, metricWinnerClass, normalizeRadarToPercent } from "../src/lib/metrics/rating-normalization.ts";

const sheet = {
  id: "duke",
  record: { wins: 28, losses: 2 },
  predictiveMetrics: { netRanking: 2, kenpomAdjEm: 1, twoFgPct: 61.3, ftPct: 72.7 },
  resumeMetrics: { wab: 4, kpi: 3, q1Wins: 12, q1Losses: 3, q2Wins: 8, q2Losses: 0 },
};
const snapshot = {
  season: 2027,
  fetchedAt: "2026-11-29T10:17:00Z",
  record: { wins: 8, losses: 1 },
  metrics: { twoFgPct: 54.1, ftPct: null },
};

test("current comparisons use provider stats without changing the editable team sheet", () => {
  const stored = structuredClone({ ...sheet, cbbdStats: snapshot });
  const displayed = teamForSeason(stored, 2027);
  assert.deepEqual(displayed.record, snapshot.record);
  assert.deepEqual(displayed.predictiveMetrics, { netRanking: null, kenpomAdjEm: 1, twoFgPct: 54.1, ftPct: null });
  assert.equal(Object.hasOwn(displayed, "cbbdStats"), false);
  assert.deepEqual(stored, { ...sheet, cbbdStats: snapshot });
});

test("an archived matchup retains its saved record and shooting numbers", () => {
  assert.deepEqual(teamForSeason({ ...sheet, cbbdStats: snapshot }, 2026), sheet);
  assert.deepEqual(teamForSeason(sheet, 2027).record, sheet.record);
});

test("a season's official NET, WAB rank, signed WAB and quadrants overlay only that season", () => {
  const ncaaSheet = {
    season: 2027, asOf: "2026-12-07", netRank: 9, wabRank: 25, wab: -0.12,
    q1Wins: 0, q1Losses: 1, q2Wins: 2, q2Losses: 0, q3Wins: 1, q3Losses: 1, q4Wins: 2, q4Losses: 0,
  };
  const stored = { ...sheet, cbbdStats: snapshot, ncaaSheet };
  const current = teamForSeason(stored, 2027);
  assert.equal(current.predictiveMetrics.netRanking, 9);
  assert.equal(current.resumeMetrics.wab, 25);
  assert.equal(current.ncaaSheet.wab, -0.12);
  assert.equal(current.resumeMetrics.q1Wins, 0);
  assert.equal(current.resumeMetrics.q2Losses, 0);
  assert.equal(current.resumeMetrics.q4Wins, 2);
  assert.equal(current.resumeMetrics.kpi, 3);
  assert.deepEqual(current.record, snapshot.record);
  assert.deepEqual(teamForSeason(stored, 2026), sheet);
  assert.equal(stored.resumeMetrics.q1Wins, 12);
  for (const missing of [teamForSeason(sheet, 2027), teamForSeason(stored, 2028)]) {
    assert.equal(missing.predictiveMetrics.netRanking, null);
    assert.equal(missing.resumeMetrics.wab, null);
    assert.equal(missing.resumeMetrics.q1Wins, undefined);
    assert.equal(missing.resumeMetrics.q2Losses, undefined);
    assert.equal(missing.ncaaSheet, undefined);
  }
  assert.equal(ncaaReportLabel(ncaaSheet.asOf), "NCAA team sheet · Dec 7, 2026");
  assert.deepEqual([1.25, 0, -0.12].map(formatWab), ["+1.25", "0.00", "-0.12"]);
});

test("CBBD rankings and team stats can refresh independently without leaking across seasons", () => {
  const ratings = { season: 2027, rank: 11, net: 12, offense: 116, defense: 104, offenseRank: 8, defenseRank: 25 };
  const stored = { ...sheet, cbbdRatings: ratings, cbbdStats: { ...snapshot, season: 2026 } };
  const current = teamForSeason(stored, 2027);
  assert.deepEqual(current.record, sheet.record);
  assert.equal(gaugeValues(current, false).rank, 11);
  const archived = teamForSeason(stored, 2026);
  assert.deepEqual(archived.record, snapshot.record);
  assert.equal(Object.hasOwn(archived, "cbbdRatings"), false);
  assert.equal(gaugeValues(archived, false).net, undefined);
});

test("lower adjusted defensive efficiency is better for gauges and matchups", () => {
  const team = (defense) => ({ ...sheet, cbbdRatings: { defense } });
  const bounds = createRatingBounds([team(96), team(114)], false);
  assert.equal(normalizeRadarToPercent(96, bounds.defense, false), 100);
  assert.equal(normalizeRadarToPercent(114, bounds.defense, false), 0);
  assert.ok(metricWinnerClass(96, 114, false));
  assert.equal(metricWinnerClass(114, 96, false), "");
});

test("the app and the nightly job switch seasons on July 1 UTC", () => {
  assert.equal(currentBasketballSeason(new Date("2026-06-30T23:59:59Z")), 2026);
  assert.equal(currentBasketballSeason(new Date("2026-07-01T00:00:00Z")), 2027);
});

test("new and departing schools keep their own IDs on either side of the season rollover", () => {
  const schools = [
    { id: "duke" },
    { id: "saint-francis", firstD1Season: null, lastD1Season: 2026 },
    { id: "west-florida", firstD1Season: 2027, lastD1Season: null },
  ];
  const roster = (season) => schools.filter((team) => inDivisionOne(team, season)).map((team) => team.id);
  assert.deepEqual(roster(2026), ["duke", "saint-francis"]);
  assert.deepEqual(roster(2027), ["duke", "west-florida"]);
  assert.deepEqual(roster(2028), ["duke", "west-florida"]);
});
