import assert from "node:assert/strict";
import test from "node:test";
import { assignCourtPositions } from "../src/lib/scouting/court-positions.ts";

const player = (id, position, heightInches) => ({ id, name: "Player " + id, position, heightInches });

test("reserves an explicit role before assigning generic and hybrid positions", () => {
  const five = [player(1, "Point Guard", 79), player(2, "Guard", 74), player(3, "G/F", 77), player(4, "Power Forward", 78), player(5, "C", 76)];
  assert.deepEqual(assignCourtPositions(five).map(spot => spot.player.id), [1, 2, 3, 4, 5]);
  assert.deepEqual(assignCourtPositions(five).map(spot => spot.role), ["PG", "SG", "SF", "PF", "C"]);
});

test("places unknown positions by height and breaks tied heights consistently", () => {
  const five = [player(5, null, 83), player(2, null, 76), player(4, null, 80), player(1, null, 76), player(3, null, null)];
  assert.deepEqual(assignCourtPositions(five).map(spot => spot.player.id), [1, 2, 3, 4, 5]);
  assert.deepEqual(assignCourtPositions([...five].reverse()), assignCourtPositions(five));
});
