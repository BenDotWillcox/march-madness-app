/** Resolve URL endpoints against the archive's ascending list of season-ending years. */
export function normalizeHistoryRange(
  from: string | null | undefined,
  to: string | null | undefined,
  seasons: number[],
): [number, number] {
  if (!seasons.length) throw new RangeError("No historical seasons are available.");

  function closest(value: string | null | undefined, fallback: number) {
    const text = value?.trim() ?? "";
    const year = Number(text);
    if (!/^-?\d+$/.test(text) || !Number.isSafeInteger(year)) return fallback;
    return seasons.reduce((best, season) =>
      Math.abs(season - year) < Math.abs(best - year) ? season : best,
    );
  }

  const start = closest(from, seasons[0]);
  const end = closest(to, seasons[seasons.length - 1]);
  return [Math.min(start, end), Math.max(start, end)];
}
