import assert from "node:assert/strict";
import test from "node:test";
import { medianScoringRates } from "../src/lib/scouting/scoring-mix.ts";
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

test("league medians and highs use the reporting teams for each category, side and measure", () => {
  const noData = scoringRates(null, null);
  const result = medianScoringRates([
    { offense: scoringRates({ total: 100, inPaint: 25, fastBreak: 0 }, 50), defense: noData },
    { offense: scoringRates({ total: 10, inPaint: 2, fastBreak: 4 }, null), defense: scoringRates({ total: 10, inPaint: 2 }, 8) },
    { offense: scoringRates({ total: 1000, inPaint: 800 }, 1000), defense: noData },
  ]);
  assert.deepEqual(result.share.offense.inPaint, { value: 25, max: 80, teams: 3 });
  assert.deepEqual(result.per100.offense.inPaint, { value: 65, max: 80, teams: 2 });
  assert.deepEqual(result.share.offense.fastBreak, { value: 20, max: 40, teams: 2 });
  assert.deepEqual(result.per100.offense.fastBreak, { value: 0, max: 0, teams: 1 });
  assert.deepEqual(result.share.defense.inPaint, { value: 20, max: 20, teams: 1 });
  assert.deepEqual(result.per100.defense.inPaint, { value: 25, max: 25, teams: 1 });
  assert.deepEqual(result.share.defense.offTurnovers, { value: null, max: null, teams: 0 });
  assert.deepEqual(medianScoringRates([]).per100.defense.inPaint, { value: null, max: null, teams: 0 });
});
