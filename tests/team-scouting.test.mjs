import assert from "node:assert/strict";
import test from "node:test";
import { teamScouting } from "../src/lib/scouting/team-scouting.ts";

const roster = [1, 2, 3, 4, 5, 6].map((id) => ({ id, name: `Player ${id}`, height: 72 + id }));
const games = Array.from({ length: 5 }, (_, i) => ({
  gameId: i + 1, startDate: `2026-11-0${i + 1}T22:00:00Z`,
  players: roster.map(({ id }) => ({ athleteId: id,
    minutes: id === 1 ? 10 : 38, starter: id <= 5 })),
}));
const row = {
  roster, previous_roster_ids: [1, 2, 3, 4, 5], recent_games: games, lineups_fetched_at: null,
  players: [{ athleteId: 1, name: "Player 1", games: 10, minutes: 50, points: 0,
    freeThrows: { made: 4, attempted: 5 }, threePointFieldGoals: { made: 2, attempted: 8 } },
    { athleteId: 2, name: "Player 2", games: 10, minutes: 49 },
    { athleteId: 6, name: "Player 6", games: 10, minutes: 295 }],
  scoring: { games: 10, pace: 70, teamStats: { points: { total: 720, inPaint: 300, offTurnovers: 80, fastBreak: 0 } } },
  lineups: [{ athletes: roster.slice(0, 5), totalSeconds: 1800, netRating: 3.4, pace: 68,
    teamStats: { points: 49, possessions: 52, threePointers: { made: 4, attempted: 10 } }, opponentStats: { points: 42 } }],
};

test("uses five MPG inclusively, athlete IDs across rosters and the latest game's starters", () => {
  const scout = teamScouting(row);
  assert.deepEqual(scout.rotation.map((p) => p.id), [6, 1]);
  const [newPlayer, starter] = scout.rotation;
  assert.equal(newPlayer.isNew, true);
  assert.equal(newPlayer.isStarter, false);
  assert.equal(starter.isStarter, true);
  assert.equal(starter.isNew, false);
  assert.equal(starter.minutesPerGame, 5);
  assert.equal(starter.lastFiveMpg, 10);
  assert.equal(starter.minutesDoubled, true);
  assert.equal(starter.pointsPerGame, 0);
  assert.equal(starter.assistsPerGame, null);
});

test("a pending last game keeps recent minutes empty and dates starters to their confirmed game", () => {
  const incomplete = teamScouting({ ...row, recent_games: [...games.slice(0, 4), { ...games[4], players: null }],
    previous_roster_ids: [] });
  assert.ok(incomplete.rotation.every((p) => !p.isNew && !p.minutesDoubled && p.lastFiveMpg === null && p.recentMpg === null));
  assert.equal(incomplete.lastGameDate, games[4].startDate);
  assert.equal(incomplete.starterGameDate, games[3].startDate);
  assert.equal(incomplete.rotation.find(p => p.id === 1).isStarter, true);
  assert.equal(incomplete.recentGameCount, 0);
});

test("reports partial recent coverage without averaging across a gap or marking five-game increases", () => {
  const partial = teamScouting({ ...row, recent_games: [...games.slice(0, 2), { ...games[2], players: null }, ...games.slice(3)] });
  assert.equal(partial.recentGameCount, 2);
  assert.equal(partial.recentGameTarget, 5);
  const starter = partial.rotation.find(p => p.id === 1);
  assert.equal(starter.recentMpg, 10);
  assert.equal(starter.lastFiveMpg, null);
  assert.equal(starter.minutesDoubled, false);
});

test("a partial team box supports a player's recorded minutes but cannot establish an unlisted player sat out", () => {
  const partial = teamScouting({ ...row, recent_games: [{ ...games[4], players: [games[4].players[0]] }, ...games.slice(0, 4)] });
  assert.equal(partial.rotation.find(p => p.id === 1).lastFiveMpg, 10);
  assert.equal(partial.rotation.find(p => p.id === 6).lastFiveMpg, null);
});

test("player shooting rates use season totals and distinguish zero attempts from zero makes", () => {
  const [_, shooter] = teamScouting(row).rotation;
  assert.deepEqual([shooter.freeThrowsMadePerGame, shooter.freeThrowsAttemptedPerGame, shooter.freeThrowPct, shooter.threePct], [.4,.5,80,25]);
  const zero = teamScouting({ ...row, players: [{ ...row.players[0], freeThrows: { made: 0, attempted: 0 }, threePointFieldGoals: { made: 0, attempted: 5 } }] }).rotation[0];
  assert.equal(zero.threePct, 0);
  assert.equal(zero.freeThrowPct, null);
  assert.equal(zero.freeThrowsAttemptedPerGame, 0);
});

test("computes raw plus/minus, full five-player height and shooting on actual attempts", () => {
  const scout = teamScouting(row);
  assert.equal(scout.lineups[0].plusMinus, 7);
  assert.equal(scout.lineups[0].netRating, 3.4);
  assert.equal(scout.lineups[0].avgHeightInches, 75);
  assert.equal(scout.lineups[0].threePct, 40);
  const partialRoster = teamScouting({ ...row, players: [{ ...row.players[0], position: "PG" }] });
  assert.deepEqual(partialRoster.lineups[0].players[0], { id: 1, name: "Player 1", heightInches: 73, position: "PG" });
  const incomplete = teamScouting({ ...row, roster: roster.slice(0, 4), lineups: [
    { ...row.lineups[0], teamStats: { threePointers: { made: 0, attempted: 0 } } },
  ] });
  assert.equal(incomplete.lineups[0].avgHeightInches, null);
  assert.equal(incomplete.lineups[0].threePct, null);
  assert.equal(incomplete.lineups[0].plusMinus, null);
});

test("scoring categories use team games, preserve zero and distinguish missing opponent counts", () => {
  const { scoring } = teamScouting(row);
  assert.equal(scoring.offense.paintPerGame, 30);
  assert.equal(scoring.offense.fastBreakPerGame, 0);
  assert.equal(scoring.defense.paintPerGame, null);
  assert.equal(teamScouting({ ...row, scoring: null }).scoring, null);
});
