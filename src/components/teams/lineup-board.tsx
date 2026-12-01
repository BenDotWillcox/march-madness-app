"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { assignCourtPositions, type CourtPlayer } from "@/lib/scouting/court-positions";
import type { ScoutingLineup } from "@/lib/scouting/team-scouting";
import { teamColorInk } from "@/lib/team-color";
import styles from "./lineup-board.module.css";
import { useMobileLayout } from "@/components/ui/use-mobile-layout";

export type CourtTeam = { teamId: string; teamName: string; color?: string | null; lineup: ScoutingLineup };
type Point = { x: number; y: number };
type Drag = { key: string; pointerId: number; from: Point; startX: number; startY: number };

function value(n: number | null, digits = 1, signed = false) {
  if (n == null) return "—";
  return (signed && n > 0 ? "+" : "") + n.toFixed(digits);
}

function shortName(name: string) {
  const parts = name.trim().split(/\s+/);
  const suffix = /^(?:Jr|Sr|II|III|IV|V)\.?$/i.test(parts[parts.length - 1]);
  return parts.slice(suffix ? -2 : -1).join(" ");
}

function bio(player: CourtPlayer) {
  return [player.position, player.heightInches ? Math.floor(player.heightInches / 12) + "′ " + (player.heightInches % 12) + "″" : null].filter(Boolean).join(" · ");
}

function CourtLines() {
  return (
    <svg className={styles.lines} viewBox="0 0 500 400" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M8 8h484v384H8z" />
        <path className={styles.paint} d="M191 8h118v151H191z" />
        <path d="M191 159a59 48 0 0 0 118 0" />
        <path d="M191 159a59 48 0 0 1 118 0" strokeDasharray="5 5" opacity=".65" />
        <path d="M34 8v60c0 101 99 172 216 172s216-71 216-172V8" />
        <path d="M216 47a34 27 0 0 0 68 0" />
        <path d="M191 71h-9m9 29h-5m5 21h-5m5 21h-5m123-71h9m-9 29h5m-5 21h5m-5 21h5" />
        <path d="M192 392a58 47 0 0 1 116 0" />
      </g>
      <path d="M222 30h56" stroke="#26382e" strokeWidth="4" strokeLinecap="round" />
      <path d="M250 31v5" stroke="#7c421c" strokeWidth="3" />
      <ellipse cx="250" cy="43" rx="9" ry="7" fill="none" stroke="#a94823" strokeWidth="3" />
    </svg>
  );
}

type CourtProps = { teams: CourtTeam[]; courtRef: RefObject<HTMLElement | null> };

export function LineupCourt({ teams, courtRef }: CourtProps) {
  // A substitution or team change starts a fresh arrangement. Sorting the
  // lineup table and revalidating the same five keep the user's placements.
  const identity = teams.map(team => team.teamId + "/" + team.lineup.id).join("|");
  return <Court key={identity} teams={teams} courtRef={courtRef} />;
}

function Court({ teams, courtRef }: CourtProps) {
  const floor = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [moved, setMoved] = useState<Record<string, Point>>({});
  const [active, setActive] = useState<string | null>(null);
  const [focusedPlayer, setFocusedPlayer] = useState<string | null>(null);
  const hint = useId();
  const placements = useMemo(() => teams.map((team, side) => ({
    ...team, ink: teamColorInk(team.color || (side === 0 ? "#214e3c" : "#994824")),
    spots: assignCourtPositions(team.lineup.players).map(spot => ({
      ...spot,
      key: side + "/" + team.teamId + "/" + spot.player.id,
      detail: [spot.player.name, spot.label, bio(spot.player)].filter(Boolean).join(" · "),
    })),
  })), [teams]);

  function move(key: string, next: Point, button: HTMLButtonElement) {
    const bounds = floor.current?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height) return;
    const marker = button.getBoundingClientRect();
    const padX = Math.min(49, (marker.width / 2 + 2) * 100 / bounds.width);
    const padY = Math.min(49, (marker.height / 2 + 2) * 100 / bounds.height);
    const point = {
      x: Math.max(padX, Math.min(100 - padX, next.x)),
      y: Math.max(padY, Math.min(100 - padY, next.y)),
    };
    setMoved(previous => ({ ...previous, [key]: point }));
  }

  function start(event: PointerEvent<HTMLButtonElement>, key: string, from: Point) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { key, pointerId: event.pointerId, from, startX: event.clientX, startY: event.clientY };
    setActive(key);
  }

  function track(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (current?.pointerId !== event.pointerId || !floor.current) return;
    const bounds = floor.current.getBoundingClientRect();
    move(current.key, {
      x: current.from.x + (event.clientX - current.startX) * 100 / bounds.width,
      y: current.from.y + (event.clientY - current.startY) * 100 / bounds.height,
    }, event.currentTarget);
  }

  function stop(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setActive(null);
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, key: string, point: Point) {
    const directions: Record<string, Point> = {
      ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 },
    };
    const delta = directions[event.key];
    if (!delta) return;
    event.preventDefault();
    const step = event.shiftKey ? 5 : 1;
    move(key, { x: point.x + delta.x * step, y: point.y + delta.y * step }, event.currentTarget);
  }

  return (
    <section ref={courtRef} tabIndex={-1} className={styles.board} aria-label="Lineup court">
      <header className={styles.courtHeader}>
        <div className={styles.teamKeys}>
          {placements.map((team, side) => (
            <div className={styles.teamKey} key={side + "/" + team.teamId} style={{ "--ink": team.ink } as CSSProperties}>
              <span className={styles.swatch} data-side={side} aria-hidden="true" />
              <div><strong>{team.teamName}</strong><small>{value(team.lineup.minutes)} min together · {value(team.lineup.plusMinus, 0, true)} +/−</small></div>
            </div>
          ))}
        </div>
        <button type="button" className={styles.reset} disabled={!Object.keys(moved).length} onClick={() => setMoved({})}>
          <RotateCcw size={14} aria-hidden="true" /> Reset positions
        </button>
      </header>
      <div className={styles.diagram}>
        <div ref={floor} className={styles.floor} data-matchup={placements.length > 1 || undefined} role="group" aria-label="Draggable half court" aria-describedby={hint}>
          <CourtLines />
          {placements.map((team, side) => team.spots.map(({ player, role, label, x, y, key, detail }) => {
            const paired = placements.length > 1;
            // Shade the same spot from the basket side. Give the elbow and
            // point guard enough separation for both names on narrow courts.
            const offset = role === "PG" ? 5 : role === "PF" ? -6 : 0;
            const point = moved[key] ?? {
              x: paired && role === "PG" ? x - 3 : x,
              y: paired ? y + offset + (side === 0 ? 8 : -8) : y,
            };
            return (
              <button type="button" key={key} className={styles.player} data-side={side} data-active={active === key || undefined}
                style={{ "--ink": team.ink, left: point.x + "%", top: point.y + "%" } as CSSProperties}
                aria-label={[team.teamName, player.name, label].join(", ")} aria-describedby={hint}
                title={detail}
                onFocus={() => setFocusedPlayer(key)}
                onBlur={() => setFocusedPlayer(null)}
                onPointerDown={event => start(event, key, point)} onPointerMove={track}
                onLostPointerCapture={stop} onPointerUp={stop} onPointerCancel={stop}
                onKeyDown={event => keyboard(event, key, point)}>
                <span className={styles.disc}>{role}</span><span className={styles.tag}>{shortName(player.name)}</span>
              </button>
            );
          }))}
        </div>
        <aside className={styles.rosters} aria-label="Players on court">
          {placements.map((team, side) => (
            <div className={styles.roster} key={side + "/" + team.teamId} style={{ "--ink": team.ink } as CSSProperties}>
              <h5><span className={styles.swatch} data-side={side} aria-hidden="true" />{team.teamName}</h5>
              <ul>{team.spots.map(({ player, role }) => (
                <li key={player.id}><b>{role}</b><span>{player.name}</span></li>
              ))}</ul>
            </div>
          ))}
        </aside>
      </div>
      <footer className={styles.hint}>
        <div className={styles.playerDetails}>
          {placements.map(team => team.spots.map(({ key, detail }) => (
            <strong key={key} data-focused={focusedPlayer === key || undefined}>{detail}</strong>
          )))}
        </div>
        <span id={hint}>Drag a player or focus one and use the arrow keys to move.</span>
      </footer>
    </section>
  );
}

type Column = "names" | "minutes" | "possessions" | "plusMinus" | "offensiveRating" | "defensiveRating" | "netRating" | "pace" | "threePct";
type ColumnDefinition = { key: Column; label: string; title: string };
const columns: ColumnDefinition[] = [
  { key: "names", label: "Lineup", title: "Player names" },
  { key: "minutes", label: "Min", title: "Minutes together" },
  { key: "possessions", label: "Poss", title: "Offensive possessions" },
  { key: "plusMinus", label: "+/−", title: "Raw scoring margin" },
  { key: "offensiveRating", label: "Off", title: "Offensive rating" },
  { key: "defensiveRating", label: "Def", title: "Defensive rating" },
  { key: "netRating", label: "Net", title: "Net rating" },
  { key: "pace", label: "Pace", title: "Possessions per 40 minutes" },
  { key: "threePct", label: "3P%", title: "Three-point percentage" },
];
const mobileColumns = ["names", "possessions", "netRating", "minutes"] as const;
const pageSize = 5;

type TableProps = {
  onViewCourt: () => void;
  units: ScoutingLineup[]; selectedId: string | null; onSelect: (id: string) => void; teamName?: string;
  minimumPossessions: number | ""; onMinimumChange: (value: number | "") => void;
};

export function LineupTable({ units, selectedId, onSelect, teamName, minimumPossessions, onMinimumChange, onViewCourt }: TableProps) {
  const [sort, setSort] = useState<{ key: Column; ascending: boolean }>({ key: "minutes", ascending: false });
  const [requestedPage, setPage] = useState(1);
  const mobile = useMobileLayout();
  const [allStats, setAllStats] = useState(false);
  const summary = mobile && !allStats;
  const visibleColumns = summary
    ? mobileColumns.map(key => columns.find(column => column.key === key)!)
    : columns;
  const cutoff = minimumPossessions || 0;
  const sorted = useMemo(() => units.filter(unit => (unit.possessions ?? 0) >= cutoff).sort((a, b) => {
    const direction = sort.ascending ? 1 : -1;
    if (sort.key === "names") return direction * a.names.join(" · ").localeCompare(b.names.join(" · ")) || a.id.localeCompare(b.id);
    const aValue = a[sort.key], bValue = b[sort.key];
    if (aValue == null || bValue == null) return Number(aValue == null) - Number(bValue == null) || a.id.localeCompare(b.id);
    return direction * (aValue - bValue) || b.minutes - a.minutes || a.id.localeCompare(b.id);
  }), [units, sort, cutoff]);
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const first = (page - 1) * pageSize;

  function changeMinimum(value: number | "") {
    if (value !== "" && (!Number.isSafeInteger(value) || value < 0)) return;
    onMinimumChange(value);
    setPage(1);
  }

  function sortBy(key: Column) {
    setSort({ key, ascending: key === sort.key ? !sort.ascending : key === "names" || key === "defensiveRating" });
    setPage(1);
  }

  const name = teamName ? teamName + " lineups" : "Lineup table";
  return (
    <section className={styles.tablePanel} aria-label={name}>
      <header className={styles.tableControls}>
        <div><h4>{name}</h4><p>Select a lineup to place its five players on the court.</p></div>
        {mobile && <label className={styles.minimum}>Lineup stats
          <select value={allStats ? "all" : "summary"} onChange={event => setAllStats(event.target.value === "all")}>
            <option value="summary">Summary</option><option value="all">All columns</option>
          </select>
        </label>}
        <label className={styles.minimum}>
          Minimum possessions
          <input type="number" inputMode="numeric" min="0" step="1" placeholder="0"
            title="Minimum offensive possessions played together" value={minimumPossessions}
            onChange={event => changeMinimum(event.currentTarget.value === "" ? "" : event.currentTarget.valueAsNumber)} />
        </label>
      </header>
      <div className={styles.scroll} role="region" aria-label={name + " statistics"} tabIndex={0}>
        <table className={styles.table} data-summary={summary || undefined}>
          <thead><tr>{visibleColumns.map(column => (
            <th key={column.key} scope="col" aria-sort={sort.key === column.key ? (sort.ascending ? "ascending" : "descending") : undefined}>
              <button type="button" onClick={() => sortBy(column.key)} title={column.title}>
                {column.label}<span className={styles.arrow}>{sort.key === column.key && (sort.ascending
                  ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}</span>
              </button>
            </th>
          ))}</tr></thead>
          <tbody>{sorted.length === 0 && <tr><td colSpan={visibleColumns.length} className={styles.emptyResults}>
            No lineups with at least {cutoff} offensive possessions.{" "}
            <button type="button" onClick={() => changeMinimum(0)}>Clear filter</button>
          </td></tr>}{sorted.slice(first, first + pageSize).map(unit => (
            <tr key={unit.id} data-selected={unit.id === selectedId || undefined} onClick={() => onSelect(unit.id)}>
              <th scope="row"><button type="button" aria-pressed={unit.id === selectedId} title="Show lineup on court">
                {unit.names.join(" · ")}
              </button></th>
              {visibleColumns.map(({ key }) => key !== "names" && <td key={key}>
                {value(unit[key], key === "plusMinus" || key === "possessions" ? 0 : 1, key === "netRating" || key === "plusMinus")}
              </td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {mobile && selectedId && <button type="button" className={styles.viewCourt} onClick={onViewCourt}>
        View selected lineup on court
      </button>}
      <div className={styles.pagination}>
        <span aria-live="polite">{sorted.length ? `${first + 1}–${Math.min(sorted.length, first + pageSize)} of ` : ""}
          {sorted.length} {cutoff > 0 ? "qualifying " : ""}{sorted.length === 1 ? "lineup" : "lineups"}</span>
        {pageCount > 1 && <div className={styles.pager}>
          <button type="button" disabled={page === 1} aria-label="Previous lineup page" onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></button>
          <label>Page <select aria-label="Lineup page" value={page} onChange={event => setPage(Number(event.target.value))}>
            {Array.from({ length: pageCount }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select> of {pageCount}</label>
          <button type="button" disabled={page === pageCount} aria-label="Next lineup page" onClick={() => setPage(page + 1)}><ChevronRight size={16} /></button>
        </div>}
      </div>
    </section>
  );
}
