// The refresh stores source counts. Keep their denominators until the display layer.
type Shooting = { made?: number | null; attempted?: number | null };
type RosterPlayer = { id: number; name: string; jersey?: string | null; position?: string | null; height?: number | null };
type SeasonPlayer = {
  athleteId: number; name: string; position?: string | null; games: number; minutes: number;
  points?: number | null; rebounds?: { total?: number | null } | null; assists?: number | null;
  threePointFieldGoals?: Shooting | null;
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
  points?: { total?: number | null; inPaint?: number | null; offTurnovers?: number | null; fastBreak?: number | null } | null;
};
export type ScoutingRow = {
  roster: RosterPlayer[] | null; previous_roster_ids: number[] | null; players: SeasonPlayer[] | null;
  recent_games: RecentGame[] | null; lineups: SourceLineup[] | null; lineups_fetched_at: string | null;
  scoring: { games: number; pace: number | null; teamStats?: ScoringCounts | null; opponentStats?: ScoringCounts | null } | null;
};

export type RotationPlayer = {
  id: number; name: string; jersey: string | null; position: string | null; heightInches: number | null;
  minutesPerGame: number; pointsPerGame: number | null; reboundsPerGame: number | null; assistsPerGame: number | null;
  threesMadePerGame: number | null; threesAttemptedPerGame: number | null;
  isStarter: boolean; isNew: boolean; minutesDoubled: boolean; lastFiveMpg: number | null;
};
export type ScoutingLineup = {
  id: string; names: string[]; minutes: number; possessions: number | null; plusMinus: number | null;
  offensiveRating: number | null; defensiveRating: number | null; netRating: number | null;
  pace: number | null; avgHeightInches: number | null; threePct: number | null; threeAttempts: number | null;
};
type ScoringSide = { pointsPerGame: number | null; paintPerGame: number | null; fastBreakPerGame: number | null; offTurnoversPerGame: number | null };
export type ScoringProfile = { games: number; pace: number | null; offense: ScoringSide; defense: ScoringSide };
export type TeamScouting = {
  rotation: RotationPlayer[] | null; lineups: ScoutingLineup[] | null; scoring: ScoringProfile | null;
  lastGameDate: string | null; lineupsFetchedAt: string | null;
};

function numeric(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}
function perGame(value: number | null | undefined, games: number) {
  return numeric(value) && value >= 0 && games > 0 ? value / games : null;
}

function rotation(row: ScoutingRow, roster: Map<number, RosterPlayer>, recent: RecentGame[]) {
  if (!row.players) return null;
  const previous = row.previous_roster_ids?.length ? new Set(row.previous_roster_ids) : null;
  const lastStarters = recent[0]?.players?.filter((p) => p.starter === true) ?? [];
  const starters = new Set(lastStarters.length === 5 ? lastStarters.map((p) => p.athleteId) : []);
  const recentMinutes = new Map<number, number>();
  // Only count an unlisted player as a DNP when each game's box contains a full team's minutes.
  const complete = recent.length === 5 && recent.every((game) => {
    if (!game.players) return false;
    const logged = game.players.reduce((total, p) => total + (p.minutes ?? 0), 0);
    return logged >= 190 && game.players.every((p) => numeric(p.minutes) && p.minutes >= 0);
  });
  if (complete) {
    for (const game of recent) {
      for (const p of game.players ?? []) {
        recentMinutes.set(p.athleteId, (recentMinutes.get(p.athleteId) ?? 0) + (p.minutes ?? 0));
      }
    }
  }
  const players: RotationPlayer[] = [];
  for (const player of row.players) {
    const mpg = perGame(player.minutes, player.games);
    if (mpg === null || mpg < 5) continue;
    const bio = roster.get(player.athleteId);
    const minutes = recentMinutes.get(player.athleteId) ?? 0;
    const lastFiveMpg = complete ? minutes / 5 : null;
    players.push({
      id: player.athleteId, name: player.name, jersey: bio?.jersey ?? null,
      position: bio?.position || player.position || null, heightInches: bio?.height || null,
      minutesPerGame: mpg, pointsPerGame: perGame(player.points, player.games),
      reboundsPerGame: perGame(player.rebounds?.total, player.games), assistsPerGame: perGame(player.assists, player.games),
      threesMadePerGame: perGame(player.threePointFieldGoals?.made, player.games),
      threesAttemptedPerGame: perGame(player.threePointFieldGoals?.attempted, player.games),
      isStarter: starters.has(player.athleteId),
      isNew: !!bio && previous !== null && !previous.has(player.athleteId),
      lastFiveMpg, minutesDoubled: lastFiveMpg !== null && player.minutes >= minutes && lastFiveMpg >= 2 * mpg,
    });
  }
  return players.sort((a, b) => b.minutesPerGame - a.minutesPerGame || a.name.localeCompare(b.name));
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

function scoringSide(counts: ScoringCounts | null | undefined, games: number): ScoringSide {
  return {
    pointsPerGame: perGame(counts?.points?.total, games), paintPerGame: perGame(counts?.points?.inPaint, games),
    fastBreakPerGame: perGame(counts?.points?.fastBreak, games), offTurnoversPerGame: perGame(counts?.points?.offTurnovers, games),
  };
}

export function teamScouting(row: ScoutingRow): TeamScouting {
  const roster = new Map((row.roster ?? []).map((player) => [player.id, player]));
  const recent = [...(row.recent_games ?? [])].sort((a, b) => Date.parse(b.startDate) - Date.parse(a.startDate)).slice(0, 5);
  const stats = row.scoring;
  return {
    rotation: rotation(row, roster, recent), lineups: lineups(row.lineups, roster),
    scoring: stats && stats.games > 0 ? { games: stats.games, pace: stats.pace,
      offense: scoringSide(stats.teamStats, stats.games), defense: scoringSide(stats.opponentStats, stats.games) } : null,
    lineupsFetchedAt: row.lineups_fetched_at, lastGameDate: recent[0]?.startDate ?? null,
  };
}
