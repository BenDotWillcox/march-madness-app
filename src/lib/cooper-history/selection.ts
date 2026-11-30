export const HISTORY_TEAM_LIMIT = 12;

export function getExplorerSelection(requested: string[] | undefined, teams: string[]): string[] {
  if (requested === undefined) {
    const first = teams.includes("Duke") ? "Duke" : teams[0];
    return first ? [first] : [];
  }
  const names = new Map(teams.map((team) => [team.toLowerCase(), team]));
  const selected = new Set<string>();
  for (const value of requested) {
    const team = names.get(value.trim().toLowerCase());
    if (team) selected.add(team);
    if (selected.size === HISTORY_TEAM_LIMIT) break;
  }
  return [...selected];
}
