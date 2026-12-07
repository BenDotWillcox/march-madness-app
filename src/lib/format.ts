export function formatNumber(value: number | null, decimals = 1) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  return value.toFixed(decimals);
}

export function formatRecord(wins: number, losses: number) {
  return `${wins}-${losses}`;
}

export function formatRank(rank: number | null | undefined) {
  return rank != null && Number.isInteger(rank) && rank > 0 ? `#${rank}` : "—";
}

export function formatRankedRating(value: number | null | undefined, rank: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  const rating = value.toFixed(1);
  return rank == null ? rating : `${rating} (#${rank})`;
}
