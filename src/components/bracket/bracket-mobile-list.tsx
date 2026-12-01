"use client";

import { CheckIcon } from "lucide-react";
import { useState } from "react";
import { TeamNameWithLogo } from "@/components/teams/team-name-with-logo";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { BracketGame, BracketRound, BracketSlot } from "@/lib/schema/bracket";
import type { Team } from "@/lib/schema/team";
import type { BracketSlotKey } from "@/lib/bracket/engine";

const roundDisplayOrder: Array<{ round: BracketRound; label: string }> = [
  { round: "first_four", label: "First Four" },
  { round: "round_of_64", label: "Round of 64" },
  { round: "round_of_32", label: "Round of 32" },
  { round: "sweet_16", label: "Sweet 16" },
  { round: "elite_8", label: "Elite 8" },
  { round: "final_4", label: "Final Four" },
  { round: "championship", label: "Championship" },
];

const regionLabels: Record<string, string> = {
  east: "East",
  west: "West",
  south: "South",
  midwest: "Midwest",
  national: "",
};

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

type BracketMobileListProps = {
  games: BracketGame[];
  teamsById: Map<string, Team>;
  onPickWinner: (gameId: string, slot: BracketSlotKey) => void;
  onCompare: (gameId: string) => void;
};

function isWinningSlot(game: BracketGame, slot: BracketSlot) {
  if (game.winnerTeamId) return slot.teamId === game.winnerTeamId;
  if (game.winnerSourceLabel) return (slot.sourceLabel ?? null) === game.winnerSourceLabel;
  return false;
}

function formatTipoff(tipoff: string | null | undefined) {
  if (!tipoff || !tipoff.trim()) return "TBD";
  const trimmed = tipoff.trim();

  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    const d = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    if (!Number.isNaN(d.getTime())) {
      return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(d);
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(parsed);
  }

  return trimmed;
}

function SlotButton({
  game,
  slot,
  teamsById,
  onPick,
}: {
  game: BracketGame;
  slot: BracketSlot;
  teamsById: Map<string, Team>;
  onPick: () => void;
}) {
  const winning = isWinningSlot(game, slot);
  const team = slot.teamId ? teamsById.get(slot.teamId) : undefined;
  const showSeed = slot.seed && !(slot.sourceLabel ?? "").trim().startsWith(`(${slot.seed})`);

  return (
    <button
      type="button"
      className={cn(
        "flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted",
        winning && "border-primary/55 bg-accent text-accent-foreground",
      )}
      aria-pressed={winning}
      onClick={onPick}
    >
      <span className="min-w-0 flex-1 truncate leading-tight">
        {showSeed ? <span className="mr-1 font-semibold">({slot.seed})</span> : null}
        {team ? <TeamNameWithLogo teamName={team.name} /> : (slot.sourceLabel ?? "TBD")}
      </span>
      {winning && <CheckIcon className="size-3.5 shrink-0 text-primary" />}
    </button>
  );
}

function MobileGameCard({
  game,
  teamsById,
  onPickWinner,
  onCompare,
}: {
  game: BracketGame;
  teamsById: Map<string, Team>;
  onPickWinner: (gameId: string, slot: BracketSlotKey) => void;
  onCompare: (gameId: string) => void;
}) {
  const canCompare = Boolean(game.home.teamId && game.away.teamId);
  const region = regionLabels[game.region] ?? "";
  const location = game.gameInfo?.location?.trim() || "TBD";
  const tipoff = formatTipoff(game.gameInfo?.tipoff);

  return (
    <Card className="w-full gap-0 py-0">
      <CardContent className="space-y-1.5 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          {region ? (
            <span className="text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
              {region}
            </span>
          ) : (
            <span />
          )}
          <span className="text-[0.6rem] text-muted-foreground">{tipoff}</span>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
          <SlotButton
            game={game}
            slot={game.home}
            teamsById={teamsById}
            onPick={() => onPickWinner(game.id, "home")}
          />
          <span className="text-[0.6rem] font-medium text-muted-foreground">vs</span>
          <SlotButton
            game={game}
            slot={game.away}
            teamsById={teamsById}
            onPick={() => onPickWinner(game.id, "away")}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="min-w-0 text-muted-foreground">{location}</span>
          {canCompare && (
            <button type="button" className="min-h-10 shrink-0 cursor-pointer rounded px-2 font-semibold text-primary underline underline-offset-2"
              onClick={() => onCompare(game.id)}>
              Compare matchup
            </button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function BracketMobileList({ games, teamsById, onPickWinner, onCompare }: BracketMobileListProps) {
  const [round, setRound] = useState<BracketRound>("round_of_64");
  const [region, setRegion] = useState("all");
  const availableRounds = roundDisplayOrder.filter((entry) => games.some((game) => game.round === entry.round));
  const selected = availableRounds.find((entry) => entry.round === round) ?? availableRounds[0];
  if (!selected) return null;
  const roundGames = games.filter((game) => game.round === selected.round);
  const regions = Object.keys(regionLabels).filter((key) => regionLabels[key] && roundGames.some((game) => game.region === key));
  const activeRegion = regions.includes(region) ? region : "all";
  const visible = roundGames.filter((game) => activeRegion === "all" || game.region === activeRegion)
    .sort((a, b) => collator.compare(a.id, b.id));

  return (
    <section className="space-y-2" aria-label="Tournament games">
      <div className="sticky top-0 z-10 flex flex-wrap items-end gap-2 rounded-md border bg-card p-2">
        <label className="flex min-w-0 flex-1 flex-col text-xs font-semibold">Round
          <select aria-label="Round" className="min-h-10 rounded border bg-background px-2 text-sm" value={selected.round}
            onChange={(event) => { setRound(event.target.value as BracketRound); setRegion("all"); }}>
            {availableRounds.map((entry) => <option key={entry.round} value={entry.round}>{entry.label}</option>)}
          </select>
        </label>
        {regions.length > 0 && <label className="flex min-w-0 flex-1 flex-col text-xs font-semibold">Region
          <select aria-label="Region" className="min-h-10 rounded border bg-background px-2 text-sm" value={activeRegion} onChange={(event) => setRegion(event.target.value)}>
            <option value="all">All regions</option>
            {regions.map((key) => <option key={key} value={key}>{regionLabels[key]}</option>)}
          </select>
        </label>}
      </div>
      <p className="px-1 text-xs text-muted-foreground" aria-live="polite">{visible.length} {visible.length === 1 ? "game" : "games"}</p>
      {visible.map((game) => <MobileGameCard key={game.id} game={game} teamsById={teamsById}
        onPickWinner={onPickWinner} onCompare={onCompare} />)}
    </section>
  );
}
