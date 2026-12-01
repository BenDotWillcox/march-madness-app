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

// Five players have only 120 possible arrangements. Score the whole lineup so
// a generic guard cannot take the only explicit point guard's spot.
export function assignCourtPositions(players: CourtPlayer[]) {
  if (players.length !== courtSpots.length) return [];
  const ranked = players.map((player) => {
    const tokens = (player.position ?? "").toUpperCase().split(/[-/,;&–]/);
    const slots = [...new Set(tokens.flatMap(token => positionSlots[token.replace(/\s/g, "")] ?? []))];
    const typicalHeight = slots.length ? 74 + 2 * slots.reduce((sum, slot) => sum + slot, 0) / slots.length : 78;
    return { player, slots, height: player.heightInches ?? typicalHeight };
  }).sort((a, b) => a.height - b.height || a.player.id - b.player.id);

  let lowest = Infinity;
  let best: number[] = [];
  function assign(order: number[], total: number) {
    if (total >= lowest) return;
    const role = order.length;
    if (role === courtSpots.length) { lowest = total; best = order; return; }
    ranked.forEach(({ slots }, index) => {
      if (order.includes(index)) return;
      const distance = slots.length ? Math.min(...slots.map(slot => Math.abs(role - slot))) : 0;
      const cost = distance * (slots.length === 1 ? 1000 : 100) + (role - index) ** 2;
      assign([...order, index], total + cost);
    });
  }
  assign([], 0);
  return best.map((playerIndex, role) => ({ player: ranked[playerIndex].player, ...courtSpots[role] }));
}
