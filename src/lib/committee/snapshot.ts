import "server-only";
import { unstable_cache } from "next/cache";
import seed from "./2027.json";
import { assertCommitteeSeason, committeeFingerprint, parseCommitteeWorkbook } from "./parse";
import type { CommitteeSnapshot, CommitteeTeam } from "./types";

const seasonYear = 2027;
const workbook = "https://docs.google.com/spreadsheets/d/1rCm8MKYKK-mti-829HBq-iDWZW9lWzWNl_EDS34l1qE";
const tab = "433885341";
const sourceUrl = `${workbook}/edit?gid=${tab}#gid=${tab}`;
const exportUrl = `${workbook}/export?format=xlsx`;
const seedFingerprint = committeeFingerprint(seed.byTeamId);

// Cache only a fully validated snapshot. Throwing during background revalidation
// preserves the last successful response in Next's Data Cache.
const readSnapshot = unstable_cache(async (teams: CommitteeTeam[]) => {
  const response = await fetch(exportUrl, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Committee workbook HTTP ${response.status}.`);
  assertCommitteeSeason(response.headers.get("content-disposition"), seasonYear);
  const rankings = parseCommitteeWorkbook(await response.arrayBuffer(), teams, seasonYear);
  return { ...rankings, checkedAt: new Date().toISOString(), fingerprint: committeeFingerprint(rankings.byTeamId) };
}, ["committee-workbook-v2", workbook, tab, String(seasonYear)], { revalidate: 2 * 60 * 60 });

function dateFirstSeen(fingerprint: string, checkedAt: string) {
  if (fingerprint === seedFingerprint) return seed.checkedAt;
  // Key only by the values; a later successful check of unchanged data should
  // return the original observation date. Call outside the snapshot cache.
  return unstable_cache(async () => checkedAt,
    ["committee-first-seen", String(seasonYear), fingerprint], { revalidate: false })();
}

export async function loadCommitteeSnapshot(teams: readonly CommitteeTeam[], season: number): Promise<CommitteeSnapshot | null> {
  if (season !== seasonYear) return null;
  // Key the cache on stable identities, independent of order or other metrics.
  const roster = teams.map(({ id, name }) => ({ id, name })).sort((a, b) => a.id.localeCompare(b.id));
  try {
    const { fingerprint, ...snapshot } = await readSnapshot(roster);
    const firstSeenAt = await dateFirstSeen(fingerprint, snapshot.checkedAt);
    return { ...snapshot, season, sourceUrl, firstSeenAt, source: "live" };
  } catch (error) {
    console.warn("Using bundled committee snapshot:", error instanceof Error ? error.message : "source unavailable");
    const seedRows: CommitteeSnapshot["byTeamId"] = seed.byTeamId;
    const byTeamId: CommitteeSnapshot["byTeamId"] = {};
    for (const { id } of roster) {
      if (Object.hasOwn(seedRows, id)) byTeamId[id] = seedRows[id];
    }
    return { byTeamId, conferenceIds: [], season, sourceUrl, checkedAt: seed.checkedAt, firstSeenAt: seed.checkedAt, source: "seed" };
  }
}
