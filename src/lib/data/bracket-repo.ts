import { promises as fs } from "node:fs";
import path from "node:path";
import { validateBracketLinks } from "@/lib/bracket/engine";
import { bracketStateSchema, type BracketState } from "@/lib/schema/bracket";

export async function loadPublishedBracket(year: number): Promise<BracketState | null> {
  if (!Number.isInteger(year)) return null;

  const filePath = path.join(process.cwd(), "data", "brackets", `${year}.json`);
  let file: string;
  try {
    file = await fs.readFile(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }

  const bracket = bracketStateSchema.parse(JSON.parse(file));
  if (bracket.year !== year) {
    throw new Error(`Bracket year ${bracket.year} does not match ${year}.json`);
  }
  const linkErrors = validateBracketLinks(bracket);
  if (linkErrors.length > 0) {
    throw new Error(`Invalid ${year} bracket: ${linkErrors.join(", ")}`);
  }

  return bracket.games.some((game) => game.home.teamId || game.away.teamId) ? bracket : null;
}
