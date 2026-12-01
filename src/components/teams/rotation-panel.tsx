"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Tooltip } from "radix-ui";
import type { RotationPlayer, RotationSnapshot } from "@/lib/scouting/team-scouting";
import styles from "./scouting-tabs.module.css";
import { useMobileLayout } from "@/components/ui/use-mobile-layout";
import rotationStyles from "./rotation-panel.module.css";

const columns = [
  ["name", "Player"], ["minutesPerGame", "MPG"], ["recentMpg", "Last 5 MPG"],
  ["pointsPerGame", "PPG"], ["reboundsPerGame", "RPG"], ["assistsPerGame", "APG"],
  ["threesMadePerGame", "3PM"], ["threesAttemptedPerGame", "3PA"], ["threePct", "3P%"],
  ["freeThrowsMadePerGame", "FTM"], ["freeThrowsAttemptedPerGame", "FTA"], ["freeThrowPct", "FT%"],
] as const;
type SortKey = typeof columns[number][0];
const rotationGroups: { label: string; keys?: SortKey[] }[] = [
  { label: "Playing time", keys: ["name", "minutesPerGame", "recentMpg"] },
  { label: "Box score", keys: ["name", "pointsPerGame", "reboundsPerGame", "assistsPerGame"] },
  { label: "Three-pointers", keys: ["name", "threesMadePerGame", "threesAttemptedPerGame", "threePct"] },
  { label: "Free throws", keys: ["name", "freeThrowsMadePerGame", "freeThrowsAttemptedPerGame", "freeThrowPct"] },
  { label: "All columns" },
];
type Sort = { key: SortKey; ascending: boolean };
type Props = { data: RotationSnapshot | null; teamId: string; season: number; activeSeason: boolean };

function displayNumber(value: number | null, percent = false) {
  return value == null ? "—" : value.toFixed(1) + (percent ? "%" : "");
}

function displayDate(value: string | null) {
  if (!value) return "";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });
}

function Mark({ children, label, tip }: { children: ReactNode; label: string; tip: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip.Root open={open} onOpenChange={setOpen}>
      <Tooltip.Trigger className={styles.marker} type="button" aria-label={label}
        onClick={event => { event.preventDefault(); setOpen(true); }}>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className={styles.tooltip} sideOffset={5} collisionPadding={12}>
          {tip}<Tooltip.Arrow className={styles.arrow} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function PlayerName({ player, starterTip }: { player: RotationPlayer; starterTip: string }) {
  const height = player.heightInches;
  return (
    <div className={rotationStyles.player}>
      <div className={styles.playerName}>
        <span>{player.name}</span>
        {player.isNew && <Mark label={player.name + ", new this season"} tip="New to this team since last season’s roster.">*</Mark>}
        {player.minutesDoubled && <Mark label={player.name + ", minutes doubled"}
          tip={`Averaged ${displayNumber(player.lastFiveMpg)} minutes in the last five team games, at least double the season average of ${displayNumber(player.minutesPerGame)}.`}>↑</Mark>}
      </div>
      <div className={styles.playerMeta}>
        {[player.jersey && "#" + player.jersey, player.position, height != null && `${Math.floor(height / 12)}′ ${height % 12}″`].filter(Boolean).join(" · ")}
        {player.isStarter && <Mark label={player.name + ", starter"} tip={starterTip}>Starter</Mark>}
      </div>
    </div>
  );
}

function sortedPlayers(players: RotationPlayer[], sort: Sort) {
  return [...players].sort((a, b) => {
    const left = a[sort.key];
    const right = b[sort.key];
    if (left == null || right == null) return Number(left == null) - Number(right == null) || a.name.localeCompare(b.name);
    const order = typeof left === "number" && typeof right === "number"
      ? left - right : String(left).localeCompare(String(right));
    return (sort.ascending ? order : -order) || a.name.localeCompare(b.name) || a.id - b.id;
  });
}

export function Rotation({ data, teamId, season, activeSeason }: Props) {
  const mobile = useMobileLayout();
  const [groupIndex, setGroupIndex] = useState(0);
  const keys = mobile ? rotationGroups[groupIndex].keys : undefined;
  const visibleColumns = keys ? columns.filter(([key]) => keys.includes(key)) : columns;
  const [sort, setSort] = useState<Sort>({ key: "minutesPerGame", ascending: false });
  const [updated, setUpdated] = useState<{ team: string; snapshot: RotationSnapshot } | null>(null);
  const team = `${season}/${teamId}`;
  const current = updated?.team === team ? updated.snapshot : data;

  useEffect(() => {
    if (!activeSeason) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight = false;
    // The browser only reads the database cache. Scouting requests remain on the existing schedule.
    async function refresh() {
      if (controller.signal.aborted || inFlight || document.hidden) return;
      clearTimeout(timer);
      inFlight = true;
      let pending = true;
      try {
        const response = await fetch(`/api/teams/${encodeURIComponent(teamId)}/rotation?season=${season}`,
          { signal: controller.signal, cache: "no-store" });
        if (response.ok) {
          const snapshot: RotationSnapshot = await response.json();
          if (!controller.signal.aborted) setUpdated({ team, snapshot });
          pending = snapshot.recentGameCount < snapshot.recentGameTarget || snapshot.starterGameDate !== snapshot.lastGameDate
            || !snapshot.rotation?.some(p => p.freeThrowsAttemptedPerGame != null);
        }
      } catch { /* Keep the last successful snapshot while the network is unavailable. */ }
      finally {
        inFlight = false;
        if (pending && !controller.signal.aborted) timer = setTimeout(refresh, 90_000);
      }
    }
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => { controller.abort(); clearTimeout(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [activeSeason, season, team, teamId]);

  if (!current?.rotation) return <p className={styles.empty}>Player rotation data is unavailable for this team and season.</p>;
  if (!current.rotation.length) return <p className={styles.empty}>No players have reached five minutes per game this season.</p>;
  const { recentGameCount, recentGameTarget, starterGameDate, lastGameDate } = current;
  const starterDate = displayDate(starterGameDate);
  const latestConfirmed = Boolean(starterGameDate) && starterGameDate === lastGameDate;
  const starterTip = `Started the ${latestConfirmed ? "last game" : "latest game with a reported starting five"} on ${starterDate}.`;
  const recentLabel = `Last ${recentGameCount || recentGameTarget || 5} MPG`;
  return (
    <Tooltip.Provider delayDuration={180}>
      <div className={styles.panelHeader}>
        <div><h3>Season rotation</h3><p>{current.rotation.length} players averaging at least 5 minutes per game.</p></div>
        <div className={styles.legend}>
          <span><i aria-hidden="true" /> {starterDate ? `Starters · ${starterDate}` : "Starters pending"}</span>
          <span><b>*</b> New this season</span><span><b>↑</b> Minutes doubled</span>
        </div>
      </div>
      {mobile && <label className={rotationStyles.group}>Rotation stats
        <select value={groupIndex} onChange={event => setGroupIndex(Number(event.target.value))}>
          {rotationGroups.map((group, index) => <option key={group.label} value={index}>{group.label}</option>)}
        </select>
      </label>}
      <div className={styles.scroll} role="region" aria-label="Player rotation table" tabIndex={0}>
        <table className={`${styles.table} ${rotationStyles.table}`}>
          <thead><tr>{visibleColumns.map(([key, label]) => {
            const selected = sort.key === key;
            const title = key === "recentMpg" ? recentLabel : label;
            return <th key={key} scope="col" aria-sort={selected ? (sort.ascending ? "ascending" : "descending") : undefined}>
              <button type="button" onClick={() => setSort({ key, ascending: selected ? !sort.ascending : key === "name" })}>
                {title}<span className={rotationStyles.sortArrow} aria-hidden="true">{selected ? (sort.ascending ? "↑" : "↓") : "↕"}</span>
              </button>
            </th>;
          })}</tr></thead>
          <tbody>{sortedPlayers(current.rotation, sort).map(p => (
            <tr key={p.id} data-starter={p.isStarter || undefined} title={p.isStarter ? starterTip : undefined}>
              <th scope="row"><PlayerName player={p} starterTip={starterTip} /></th>
              {visibleColumns.map(([key]) => key !== "name" && <td key={key} className={key === sort.key ? styles.keyNumber : undefined}>
                {displayNumber(p[key], key === "threePct" || key === "freeThrowPct")}
              </td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className={styles.note}>
        {recentGameCount > 0
          ? `${recentLabel} includes games the player sat out.`
          : "Recent minutes will appear when the latest game’s box score arrives."}
        {recentGameCount > 0 && recentGameCount < recentGameTarget && ` ${recentGameCount} of ${recentGameTarget} recent games loaded.`}
        {starterGameDate && !latestConfirmed && ` The latest confirmed starters are from ${starterDate}.`}
        {" "}Shooting makes and attempts are per game. Percentages use season totals.
      </p>
    </Tooltip.Provider>
  );
}
