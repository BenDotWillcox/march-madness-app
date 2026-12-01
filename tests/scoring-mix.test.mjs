import assert from "node:assert/strict";
import test from "node:test";
import { teamScoringBenchmarks } from "../src/lib/scouting/scoring-mix.ts";
import { scoringRates, teamScouting } from "../src/lib/scouting/team-scouting.ts";

test("scoring profiles use the points and possessions for the corresponding side", () => {
  const profile = teamScouting({ scoring: { games: 4, pace: 70,
    teamStats: { points: { total: 300, inPaint: 120, fastBreak: 48, offTurnovers: 54 }, possessions: 240 },
    opponentStats: { points: { total: 250, inPaint: 100, fastBreak: 35, offTurnovers: 45 }, possessions: 200 },
  } }).scoring;
  assert.deepEqual(profile.offense.shares, { inPaint: 40, fastBreak: 16, offTurnovers: 18 });
  assert.deepEqual(profile.offense.per100, { inPaint: 50, fastBreak: 20, offTurnovers: 22.5 });
  assert.deepEqual(profile.defense.shares, { inPaint: 40, fastBreak: 14, offTurnovers: 18 });
  assert.deepEqual(profile.defense.per100, { inPaint: 50, fastBreak: 17.5, offTurnovers: 22.5 });
});

test("independent denominators preserve true zeros and reject impossible counts", () => {
  const noTotal = scoringRates({ inPaint: 110, fastBreak: 0, offTurnovers: -1 }, 100);
  assert.deepEqual(noTotal.shares, { inPaint: null, fastBreak: null, offTurnovers: null });
  assert.deepEqual(noTotal.per100, { inPaint: 110, fastBreak: 0, offTurnovers: null });
  const noPossessions = scoringRates({ total: 100, inPaint: 101, offTurnovers: 0 }, 0);
  assert.deepEqual(noPossessions.shares, { inPaint: null, fastBreak: null, offTurnovers: 0 });
  assert.deepEqual(noPossessions.per100, { inPaint: null, fastBreak: null, offTurnovers: null });
  assert.equal(scoringRates({ total: 100, inPaint: 101 }, 99).per100.inPaint, null);
  assert.equal(scoringRates({ total: 0, inPaint: 0 }, 50).shares.inPaint, null);
  assert.equal(scoringRates({ total: 0, inPaint: 0 }, 50).per100.inPaint, 0);
});

test("league ranges and percentiles use reporting teams for each category, side and measure", () => {
  const noData = scoringRates(null, null);
  const current = { offense: scoringRates({ total: 100, inPaint: 25, fastBreak: 0 }, 50), defense: noData };
  const cohort = [
    { teamId: "a", ...current },
    { teamId: "b", offense: scoringRates({ total: 10, inPaint: 2, fastBreak: 4 }, null), defense: scoringRates({ total: 10, inPaint: 2 }, 8) },
    { teamId: "c", offense: scoringRates({ total: 1000, inPaint: 800 }, 1000), defense: noData },
  ];
  const result = teamScoringBenchmarks(cohort, "a", current);
  assert.deepEqual(result.share.offense.inPaint, { value: 25, min: 20, max: 80, teams: 3, percentile: 50 });
  assert.deepEqual(result.per100.offense.inPaint, { value: 65, min: 50, max: 80, teams: 2, percentile: 0 });
  assert.deepEqual(result.share.offense.fastBreak, { value: 20, min: 0, max: 40, teams: 2, percentile: 0 });
  assert.deepEqual(result.per100.offense.fastBreak, { value: 0, min: 0, max: 0, teams: 1, percentile: null });
  assert.deepEqual(result.share.defense.inPaint, { value: 20, min: 20, max: 20, teams: 1, percentile: null });
  assert.deepEqual(result.per100.defense.inPaint, { value: 25, min: 25, max: 25, teams: 1, percentile: null });
  assert.deepEqual(result.share.defense.offTurnovers, { value: null, min: null, max: null, teams: 0, percentile: null });
});

test("percentiles use unrounded rates and give tied teams the midpoint of their rank positions", () => {
  const profile = fastBreak => ({
    offense: scoringRates({ total: 10000, fastBreak }, 10000), defense: scoringRates(null, null),
  });
  const cohort = [1000, 1001, 1002, 1002, 9000].map((points, i) => ({ teamId: String(i), ...profile(points) }));
  const rank = (i, rows = cohort) => teamScoringBenchmarks(rows, String(i), cohort[i]).share.offense.fastBreak.percentile;
  assert.equal(rank(0), 0);
  assert.equal(rank(1), 25);
  assert.equal(rank(2), 62.5);
  assert.equal(rank(3), 62.5);
  assert.equal(rank(4), 100);
  assert.equal(rank(2, cohort.slice(2, 4)), 50);
});

test("the displayed team replaces its cached entry even if it just joined or stopped reporting", () => {
  const profile = points => ({ offense: scoringRates({ total: 100, fastBreak: points }, 120), defense: scoringRates(null, null) });
  const cohort = [{ teamId: "a", ...profile(50) }, { teamId: "b", ...profile(30) }];
  const metric = (rows, current) => teamScoringBenchmarks(rows, "a", current).share.offense.fastBreak;
  const expected = { value: 40, min: 30, max: 50, teams: 2, percentile: 100 };
  assert.deepEqual(metric(cohort.slice(1), profile(50)), expected);
  assert.deepEqual(metric(cohort, profile(50)), expected);
  assert.deepEqual(metric(cohort, profile(10)), { value: 20, min: 10, max: 30, teams: 2, percentile: 0 });
  assert.deepEqual(metric(cohort, profile(null)), { value: 30, min: 30, max: 30, teams: 1, percentile: null });
});
