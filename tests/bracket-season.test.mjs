import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { requestedTournamentSeason, unpublishedBracketMessage } from "../src/lib/bracket/season.ts";
import { validateBracketLinks } from "../src/lib/bracket/engine.ts";

test("only an explicit valid past season selects an archive", () => {
  assert.equal(requestedTournamentSeason("2026", 2027), 2026);
  for (const value of [undefined, "2027", "2028", "2026junk", ["2026"], "026", "../2026"]) {
    assert.equal(requestedTournamentSeason(value, 2027), 2027);
  }
});

test("the complete 2026 draw remains in its season archive", async () => {
  const bracket = JSON.parse(await readFile(new URL("../data/brackets/2026.json", import.meta.url), "utf8"));
  assert.equal(bracket.year, 2026);
  assert.equal(bracket.games.length, 67);
  assert.deepEqual(validateBracketLinks(bracket), []);
  const first = bracket.games.find((game) => game.id === "first-four-1");
  assert.equal(first.winnerTeamId, "howard");
  assert.equal(first.gameInfo.location, "Dayton, OH");
});

test("the Selection Sunday date is only displayed through the 2027 selection day", () => {
  const selection = new Date("2027-03-14T18:00:00-04:00");
  assert.match(unpublishedBracketMessage(2027, selection), /March 14th, 2027/);
  assert.doesNotMatch(unpublishedBracketMessage(2028, selection), /March 14th, 2027/);
  assert.doesNotMatch(unpublishedBracketMessage(2027, new Date("2027-03-15T04:00:00Z")), /March 14th, 2027/);
});
