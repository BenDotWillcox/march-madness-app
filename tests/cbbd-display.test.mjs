import assert from "node:assert/strict";
import test from "node:test";
import { currentBasketballSeason, inDivisionOne, teamForSeason } from "../src/lib/metrics/team-season.ts";

const sheet = {
  id: "duke",
  record: { wins: 28, losses: 2 },
  predictiveMetrics: { kenpomAdjEm: 1, twoFgPct: 61.3, ftPct: 72.7 },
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
  assert.deepEqual(displayed.predictiveMetrics, { kenpomAdjEm: 1, twoFgPct: 54.1, ftPct: null });
  assert.equal(Object.hasOwn(displayed, "cbbdStats"), false);
  assert.deepEqual(stored, { ...sheet, cbbdStats: snapshot });
});

test("an archived matchup retains its saved record and shooting numbers", () => {
  assert.deepEqual(teamForSeason({ ...sheet, cbbdStats: snapshot }, 2026), sheet);
  assert.deepEqual(teamForSeason(sheet, 2027), sheet);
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
