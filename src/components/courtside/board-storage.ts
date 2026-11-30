import { z } from "zod";
import { MAX_BETTOR_LENGTH, MAX_PICK_LENGTH, MAX_PICKS, type CourtsidePick } from "./types";

export const BOARD_KEY = "courtside:picks:v1";

const ticket = z.object({
  id: z.string().min(1),
  teamA: z.string().min(1),
  teamB: z.string().min(1),
  pick: z.string().trim().min(1).max(MAX_PICK_LENGTH),
  bettor: z.string().trim().max(MAX_BETTOR_LENGTH),
}).refine((row) => row.teamA !== row.teamB);

const board = z.array(ticket).max(MAX_PICKS).refine((rows) =>
  new Set(rows.map((row) => row.id)).size === rows.length,
);

export function readPicks(raw: string | null): CourtsidePick[] | null {
  return raw === null ? null : board.parse(JSON.parse(raw));
}

// If another tab wrote first, apply only this editor's additions, edits and removals.
export function mergeChanges(base: CourtsidePick[], edited: CourtsidePick[], latest: CourtsidePick[]) {
  const before = new Map(base.map((row) => [row.id, row]));
  const after = new Map(edited.map((row) => [row.id, row]));
  const merged = latest.filter((row) => !before.has(row.id) || after.has(row.id)).map((row) =>
    before.has(row.id) && after.get(row.id) !== before.get(row.id) ? after.get(row.id)! : row,
  );
  const ids = new Set(merged.map((row) => row.id));
  return [...merged, ...edited.filter((row) => !before.has(row.id) && !ids.has(row.id))];
}
