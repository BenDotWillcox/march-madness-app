import "server-only";
import { unstable_cache } from "next/cache";
import seed from "./2027.json";
import { parseTorvikTeamSheets, torvikModifiedAt } from "./parse";
import type { CommitteeSnapshot, CommitteeTeam } from "./types";

const seasonYear = 2027;
const sourceUrl = "https://barttorvik.com/teamsheets.json";

// Only cache complete, validated team sheets. A failed background refresh
// leaves the previous successful response in Next's Data Cache.
const readSnapshot = unstable_cache(async (teams: CommitteeTeam[]) => {
  const response = await fetch(sourceUrl, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Torvik team sheets HTTP ${response.status}.`);
  const checkedAt = new Date().toISOString();
  const modifiedAt = torvikModifiedAt(response.headers.get("last-modified"), seasonYear, checkedAt, seed.modifiedAt);
  const byTeamId = parseTorvikTeamSheets(await response.json(), teams);
  return { byTeamId, modifiedAt, checkedAt };
}, ["committee-torvik", sourceUrl, String(seasonYear), seed.modifiedAt], { revalidate: 2 * 60 * 60 });

export async function loadCommitteeSnapshot(teams: readonly CommitteeTeam[], season: number): Promise<CommitteeSnapshot | null> {
  if (season !== seasonYear || !teams.length) return null;
  const roster = teams.map(({ id, name }) => ({ id, name })).sort((a, b) => a.id.localeCompare(b.id));
  try {
    const snapshot = await readSnapshot(roster);
    return { ...snapshot, season, sourceUrl, source: "live" };
  } catch (error) {
    console.warn("Using saved Torvik team sheets:", error instanceof Error ? error.message : "source unavailable");
    if (roster.some(team => !Object.hasOwn(seed.byTeamId, team.id))) return null;
    return { ...seed, season, sourceUrl, source: "seed" };
  }
}
