import assert from "node:assert/strict";
import test from "node:test";
import { assignCourtPositions } from "../src/lib/scouting/court-positions.ts";

const player = (id, position, heightInches) => ({ id, name: "Player " + id, position, heightInches });

const ids = five => assignCourtPositions(five).map(spot => spot.player.id);

test("a complete two-guard, two-forward, one-center lineup sorts by height within each group", () => {
  const five = [player(1, "Point Guard", 79), player(2, "Guard", 74), player(3, "Forward", 81),
    player(4, "Power Forward", 78), player(5, "C", 76)];
  assert.deepEqual(ids(five), [2, 1, 4, 3, 5]);
});

test("Kansas's small-ball five falls back as a unit, with Stokes at four and Kaufman-Renn at five", () => {
  const five = [
    { ...player(1, "Forward", 81), name: "Trey Kaufman-Renn" },
    { ...player(2, "Guard", 79), name: "Tre White" },
    { ...player(3, "Guard", 73), name: "Leroy Blyden Jr." },
    { ...player(4, null, 75), name: "Taylen Kinney" },
    { ...player(5, null, 80), name: "Tyran Stokes" },
  ];
  assert.deepEqual(assignCourtPositions(five).map(({ role, player }) => [role, player.name]), [
    ["PG", "Leroy Blyden Jr."], ["SG", "Taylen Kinney"], ["SF", "Tre White"],
    ["PF", "Tyran Stokes"], ["C", "Trey Kaufman-Renn"],
  ]);
});

test("complete labels with the wrong mix also use height across the whole five", () => {
  const five = [player(1, "G", 81), player(2, "G", 74), player(3, "G", 77), player(4, "F", 80), player(5, "F", 79)];
  assert.deepEqual(ids(five), [2, 3, 5, 4, 1]);
});

test("hybrids can complete the traditional groups when all five have listed positions", () => {
  const five = [player(1, "G/F", 74), player(2, "SG", 76), player(3, "Guard", 77), player(4, "F", 82), player(5, "Center", 79)];
  assert.deepEqual(ids(five), [2, 3, 1, 4, 5]);
});

test("equal heights use listed position number, then athlete ID, independent of input order", () => {
  const five = [player(1, "C", 78), player(3, "SG", 78), player(5, "PG", 78), player(2, null, 78), player(4, "SG", 78)];
  assert.deepEqual(ids(five), [5, 3, 4, 1, 2]);
  assert.deepEqual(ids([...five].reverse()), ids(five));
});

test("places unknown positions by height and breaks tied heights consistently", () => {
  const five = [player(5, null, 83), player(2, null, 76), player(4, null, 80), player(1, null, 76), player(3, null, null)];
  assert.deepEqual(assignCourtPositions(five).map(spot => spot.player.id), [1, 2, 3, 4, 5]);
  assert.deepEqual(assignCourtPositions([...five].reverse()), assignCourtPositions(five));
});
