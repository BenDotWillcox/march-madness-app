export function requestedTournamentSeason(value: string | string[] | undefined, currentSeason: number): number {
  if (typeof value !== "string" || !/^[1-9]\d{3}$/.test(value)) return currentSeason;
  const year = Number(value);
  return year <= currentSeason ? year : currentSeason;
}

export function unpublishedBracketMessage(year: number, today = new Date()): string {
  if (year === 2027 && today.getTime() < Date.parse("2027-03-15T00:00:00-04:00")) {
    return "This year’s bracket has not been revealed yet. Selection Sunday is March 14th, 2027.";
  }
  return "This year’s bracket has not been posted yet.";
}
