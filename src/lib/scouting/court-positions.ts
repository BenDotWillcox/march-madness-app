export type CourtPlayer = { id: number; name: string; position: string | null; heightInches: number | null };

export const courtSpots = [
  { role: "PG", label: "Point guard", x: 50, y: 62 },
  { role: "SG", label: "Shooting guard", x: 17, y: 54 },
  { role: "SF", label: "Small forward", x: 83, y: 55 },
  { role: "PF", label: "Power forward", x: 62, y: 40 },
  { role: "C", label: "Center", x: 40, y: 22 },
] as const;

const positionSlots: Record<string, number[]> = {
  PG: [0], POINTGUARD: [0], SG: [1], SHOOTINGGUARD: [1], SF: [2], SMALLFORWARD: [2],
  PF: [3], POWERFORWARD: [3], C: [4], CENTER: [4], CENTRE: [4],
  G: [0, 1], GUARD: [0, 1], WING: [1, 2], F: [2, 3], FORWARD: [2, 3],
};

// Complete position data chooses the groups. Within groups, and whenever the
// five cannot form a traditional lineup, the shorter player takes the lower spot.
export function assignCourtPositions(players: CourtPlayer[]) {
  if (players.length !== courtSpots.length) return [];
  const ranked = players.map((player) => {
    const tokens = (player.position ?? "").toUpperCase().split(/[-/,;&–]/);
    const slots = [...new Set(tokens.flatMap(token => positionSlots[token.replace(/\s/g, "")] ?? []))];
    // Broad labels use the midpoint of their roles, e.g. Guard = 1.5.
    const positionNumber = slots.length
      ? 1 + slots.reduce((sum, slot) => sum + slot, 0) / slots.length
      : null;
    // Preserve the existing height estimate only when the roster lacks a measurement.
    const height = player.heightInches ?? (positionNumber === null ? 78 : 72 + 2 * positionNumber);
    const groups = slots.map(slot => slot < 2 ? "guard" : slot < 4 ? "forward" : "center");
    return { player, height, positionNumber, groups };
  }).sort((a, b) => a.height - b.height
    || (a.positionNumber ?? 6) - (b.positionNumber ?? 6)
    || a.player.id - b.player.id);

  const traditional = ["guard", "guard", "forward", "forward", "center"] as const;
  type RankedPlayer = (typeof ranked)[number];
  // A G/F or F/C may fit either group. Try players in height order and keep an
  // assignment only if the entire five fits, including a listed center.
  function fitGroups(remaining: RankedPlayer[], depth: number): RankedPlayer[] | null {
    if (!remaining.length) return [];
    for (const candidate of remaining) {
      if (!candidate.groups.includes(traditional[depth])) continue;
      const rest = fitGroups(remaining.filter(p => p !== candidate), depth + 1);
      if (rest) return [candidate, ...rest];
    }
    return null;
  }

  const ordered = ranked.every(p => p.groups.length) ? fitGroups(ranked, 0) ?? ranked : ranked;
  return ordered.map(({ player }, slot) => ({ player, ...courtSpots[slot] }));
}
