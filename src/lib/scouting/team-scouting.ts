import type { ScoringPoints, ScoringRates } from "./scoring-mix";

// The refresh stores source counts. Keep their denominators until the display layer.
type Shooting = { made?: number | null; attempted?: number | null };
type RosterPlayer = { id: number; name: string; jersey?: string | null; position?: string | null; height?: number | null };
type SeasonPlayer = {
  athleteId: number; name: string; position?: string | null; games: number; minutes: number;
  points?: number | null; rebounds?: { total?: number | null } | null; assists?: number | null;
  threePointFieldGoals?: Shooting | null; freeThrows?: Shooting | null;
};
type GamePlayer = { athleteId: number; minutes: number | null; starter: boolean | null };
type RecentGame = { gameId: number; startDate: string; players: GamePlayer[] | null };
type LineupUnit = { points?: number | null; possessions?: number | null; threePointers?: Shooting | null };
type SourceLineup = {
  athletes: { id: number; name: string }[]; totalSeconds: number; teamStats?: LineupUnit | null;
  opponentStats?: LineupUnit | null; pace?: number | null; netRating?: number | null;
  offenseRating?: number | null; defenseRating?: number | null;
};
type ScoringCounts = {
  points?: ScoringPoints | null; possessions?: number | null;
};
export type ScoutingRow = {
  roster: RosterPlayer[] | null; previous_roster_ids: number[] | null; players: SeasonPlayer[] | null;
  recent_games: RecentGame[] | null; lineups: SourceLineup[] | null; lineups_fetched_at: string | null;
  scoring: { games: number; pace: number | null; teamStats?: ScoringCounts | null; opponentStats?: ScoringCounts | null } | null;
};

export type RotationPlayer = {
  id: number; name: string; jersey: string | null; position: string | null; heightInches: number | null;
  minutesPerGame: number; pointsPerGame: number | null; reboundsPerGame: number | null; assistsPerGame: number | null;
  threesMadePerGame: number | null; threesAttemptedPerGame: number | null; threePct: number | null;
  freeThrowsMadePerGame: number | null; freeThrowsAttemptedPerGame: number | null; freeThrowPct: number | null;
  recentMpg: number | null;
  isStarter: boolean; isNew: boolean; minutesDoubled: boolean; lastFiveMpg: number | null;
};
export type ScoutingLineup = {
  players: { id: number; name: string; position: string | null; heightInches: number | null }[];
  id: string; names: string[]; minutes: number; possessions: number | null; plusMinus: number | null;
  offensiveRating: number | null; defensiveRating: number | null; netRating: number | null;
  pace: number | null; avgHeightInches: number | null; threePct: number | null; threeAttempts: number | null;
};
type ScoringSide = ScoringRates & { pointsPerGame: number | null; paintPerGame: number | null; fastBreakPerGame: number | null; offTurnoversPerGame: number | null };
export type ScoringProfile = { games: number; pace: number | null; offense: ScoringSide; defense: ScoringSide };
export type RotationSnapshot = {
  rotation: RotationPlayer[] | null; lastGameDate: string | null; starterGameDate: string | null;
  recentGameCount: number; recentGameTarget: number;
};
export type TeamScouting = RotationSnapshot & {
  lineups: ScoutingLineup[] | null; scoring: ScoringProfile | null; lineupsFetchedAt: string | null;
};

function numeric(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function perGame(value: number | null | undefined, games: number) {
  return numeric(value) && value >= 0 && games > 0 ? value / games : null;
}

function shotPercentage(shots: Shooting | null | undefined) {
  return numeric(shots?.made) && numeric(shots.attempted) && shots.attempted > 0
    && shots.made >= 0 && shots.made <= shots.attempted ? 100 * shots.made / shots.attempted : null;
}

type RotationSource = Pick<ScoutingRow, "players" | "roster" | "recent_games" | "previous_roster_ids">;

export function rotationSnapshot(row: RotationSource, teamGames: number | null): RotationSnapshot {
  const roster = new Map((row.roster ?? []).map((player) => [player.id, player]));
  const recent = [...(row.recent_games ?? [])].sort((a, b) => Date.parse(b.startDate) - Date.parse(a.startDate)).slice(0, 5);
  const previous = row.previous_roster_ids?.length ? new Set(row.previous_roster_ids) : null;
  const starterGame = recent.find(g => g.players?.filter(p => p.starter === true).length === 5);
  const starters = new Set(starterGame?.players?.filter(p => p.starter === true).map(p => p.athleteId));
  const boxes = [];
  for (const game of recent) {
    if (!game.players?.length) break; // A gap ends the contiguous window of latest games.
    const minutes = new Map(game.players.map(p => [p.athleteId, p.minutes]));
    const total = game.players.reduce((sum, p) => sum + (p.minutes ?? 0), 0);
    // Five players × 40 minutes, with another 25 player-minutes per overtime.
    // Integer rounding can move the reported total a few minutes in either direction.
    const expected = 200 + 25 * Math.max(0, Math.round((total - 200) / 25));
    const complete = Math.abs(total - expected) <= 5 && game.players.every(p => numeric(p.minutes) && p.minutes >= 0);
    boxes.push({ minutes, complete });
  }
  const coverage = { lastGameDate: recent[0]?.startDate ?? null, starterGameDate: starterGame?.startDate ?? null,
    recentGameCount: boxes.length, recentGameTarget: Math.min(5, Math.max(teamGames ?? 5, recent.length)) };
  if (!row.players) return { ...coverage, rotation: null };
  const players: RotationPlayer[] = [];
  for (const player of row.players) {
    const mpg = perGame(player.minutes, player.games);
    if (mpg === null || mpg < 5) continue;
    const bio = roster.get(player.athleteId);
    let recentTotal: number | null = 0;
    for (const box of boxes) {
      const logged = box.minutes.get(player.athleteId);
      if (numeric(logged) && logged >= 0) recentTotal += logged;
      else if (logged !== undefined || !box.complete) { recentTotal = null; break; }
    }
    const recentMpg = recentTotal !== null && boxes.length > 0 ? recentTotal / boxes.length : null;
    const lastFiveMpg = boxes.length === 5 ? recentMpg : null;
    players.push({
      id: player.athleteId, name: player.name, jersey: bio?.jersey ?? null,
      position: bio?.position || player.position || null, heightInches: bio?.height || null,
      minutesPerGame: mpg, pointsPerGame: perGame(player.points, player.games),
      reboundsPerGame: perGame(player.rebounds?.total, player.games), assistsPerGame: perGame(player.assists, player.games),
      threesMadePerGame: perGame(player.threePointFieldGoals?.made, player.games),
      threesAttemptedPerGame: perGame(player.threePointFieldGoals?.attempted, player.games),
      threePct: shotPercentage(player.threePointFieldGoals),
      freeThrowsMadePerGame: perGame(player.freeThrows?.made, player.games),
      freeThrowsAttemptedPerGame: perGame(player.freeThrows?.attempted, player.games),
      freeThrowPct: shotPercentage(player.freeThrows),
      isStarter: starters.has(player.athleteId),
      isNew: !!bio && previous !== null && !previous.has(player.athleteId),
      recentMpg, lastFiveMpg, minutesDoubled: lastFiveMpg !== null && recentTotal !== null && player.minutes >= recentTotal && lastFiveMpg >= 2 * mpg,
    });
  }
  return { ...coverage, rotation: players.sort((a, b) => b.minutesPerGame - a.minutesPerGame || a.name.localeCompare(b.name)) };
}

function lineups(source: SourceLineup[] | null, roster: Map<number, RosterPlayer>): ScoutingLineup[] | null {
  if (!source) return null;
  return source.filter((unit) => unit.athletes?.length === 5 && new Set(unit.athletes.map(p => p.id)).size === 5 && unit.totalSeconds > 0)
    .map((unit) => {
      const points = unit.teamStats?.points;
      const allowed = unit.opponentStats?.points;
      const attempts = unit.teamStats?.threePointers?.attempted;
      const made = unit.teamStats?.threePointers?.made;
      const heights = unit.athletes.map((p) => roster.get(p.id)?.height);
      const avgHeightInches = heights.every((h): h is number => numeric(h) && h > 0)
        ? heights.reduce((sum, h) => sum + h, 0) / 5 : null;
      return {
        id: unit.athletes.map((p) => p.id).sort((a, b) => a - b).join("-"),
        players: unit.athletes.map((athlete) => {
          const bio = roster.get(athlete.id);
          return { id: athlete.id, name: athlete.name, position: bio?.position ?? null, heightInches: bio?.height || null };
        }),
        names: unit.athletes.map((p) => p.name), minutes: unit.totalSeconds / 60,
        possessions: unit.teamStats?.possessions ?? null,
        plusMinus: numeric(points) && numeric(allowed) ? points - allowed : null,
        offensiveRating: unit.offenseRating ?? null, defensiveRating: unit.defenseRating ?? null,
        netRating: unit.netRating ?? null, pace: unit.pace ?? null, avgHeightInches,
        threePct: numeric(made) && numeric(attempts) && attempts > 0 ? 100 * made / attempts : null,
        threeAttempts: attempts ?? null,
      };
    }).sort((a, b) => b.minutes - a.minutes || a.id.localeCompare(b.id));
}

export function scoringRates(points: ScoringPoints | null | undefined, possessions: number | null | undefined): ScoringRates {
  const total = points?.total;
  function rates(denominator: number | null | undefined) {
    function rate(value: number | null | undefined) {
      if (!numeric(denominator) || denominator <= 0 || !numeric(value) || value < 0) return null;
      if (numeric(total) && total >= 0 && value > total) return null;
      return 100 * value / denominator;
    }
    return { inPaint: rate(points?.inPaint), fastBreak: rate(points?.fastBreak), offTurnovers: rate(points?.offTurnovers) };
  }
  return { shares: rates(total), per100: rates(possessions) };
}

function scoringSide(counts: ScoringCounts | null | undefined, games: number): ScoringSide {
  return {
    ...scoringRates(counts?.points, counts?.possessions),
    pointsPerGame: perGame(counts?.points?.total, games), paintPerGame: perGame(counts?.points?.inPaint, games),
    fastBreakPerGame: perGame(counts?.points?.fastBreak, games), offTurnoversPerGame: perGame(counts?.points?.offTurnovers, games),
  };
}

export function teamScouting(row: ScoutingRow): TeamScouting {
  const roster = new Map((row.roster ?? []).map((player) => [player.id, player]));
  for (const player of row.players ?? []) {
    const bio = roster.get(player.athleteId);
    if (!bio?.position && player.position) {
      roster.set(player.athleteId, { id: player.athleteId, name: player.name, ...bio, position: player.position });
    }
  }
  const stats = row.scoring;
  return {
    ...rotationSnapshot(row, stats?.games ?? null), lineups: lineups(row.lineups, roster),
    scoring: stats && stats.games > 0 ? { games: stats.games, pace: stats.pace,
      offense: scoringSide(stats.teamStats, stats.games), defense: scoringSide(stats.opponentStats, stats.games) } : null,
    lineupsFetchedAt: row.lineups_fetched_at,
  };
}
