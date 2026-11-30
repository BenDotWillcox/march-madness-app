import assert from "node:assert/strict";
import test from "node:test";
import { groupTeamNotes } from "../src/lib/notes/by-season.ts";

test("notes open on the current season even if an older note was just edited", () => {
  const oldEdited = { id: "c", season: 2025, updatedAt: "2026-11-29" };
  const current = { id: "d", season: 2027, updatedAt: "2026-11-28" };
  const lastYear = { id: "b", season: 2026, updatedAt: "2026-03-29" };
  const olderLastYear = { id: "a", season: 2026, updatedAt: "2026-03-16" };
  const notes = [oldEdited, current, lastYear, olderLastYear];
  assert.deepEqual(groupTeamNotes(notes, 2027), {
    current: [current],
    previous: [[2026, [lastYear, olderLastYear]], [2025, [oldEdited]]],
  });
  assert.deepEqual(groupTeamNotes([lastYear], 2027), {
    current: [],
    previous: [[2026, [lastYear]]],
  });
  assert.deepEqual(groupTeamNotes([], 2027), { current: [], previous: [] });
});
