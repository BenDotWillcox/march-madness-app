import assert from "node:assert/strict";
import test from "node:test";
import { lineupExtremes, versatilityDomain } from "../src/lib/scouting/league-benchmarks.ts";

const unit = (id, stats) => ({ id, minutes: 16, possessions: 50, ...stats });

test("lineup extremes compare only measured, qualified units and preserve one real sample", () => {
  const units = [unit("slow", { pace: 60, threePct: 0, threeAttempts: 10 }),
    unit("fast", { pace: 80, threePct: 90, threeAttempts: 9 }),
    unit("short", { pace: 99, possessions: 49, threePct: 100, threeAttempts: 10 }),
    unit("missing", { pace: null, threePct: null, threeAttempts: 30 })];
  const pace = lineupExtremes(units, "pace"), shooting = lineupExtremes(units, "threePct");
  assert.deepEqual([pace.count, pace.low.id, pace.high.id], [2, "slow", "fast"]);
  assert.deepEqual([shooting.count, shooting.low.id, shooting.high.id], [1, "slow", "slow"]);
  assert.equal(lineupExtremes(units, "avgHeightInches").count, 0);
});

test("the axis includes league averages outside the lineup range and can display tied units", () => {
  for (const points of [[0], [100], [0, 100], [31, 33, 56]]) {
    const [start, end] = versatilityDomain("threePct", points);
    assert.ok(start >= 0 && end <= 100 && end > start);
    assert.ok(points.every((p) => p >= start && p <= end));
  }
  const tied = lineupExtremes([unit("a", { avgHeightInches: 77 }), unit("b", { minutes: 20, avgHeightInches: 77 })], "avgHeightInches");
  assert.equal(tied.low.id, "b");
  assert.equal(tied.high.id, "b");
});
