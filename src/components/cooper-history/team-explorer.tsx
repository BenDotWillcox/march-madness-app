"use client";

import Image from "next/image";
import { Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { HistorySeries } from "@/lib/cooper-history/rankings";
import { normalizeHistoryRange } from "@/lib/cooper-history/range";
import { getExplorerSelection, HISTORY_TEAM_LIMIT } from "@/lib/cooper-history/selection";
import { getHistoryTeam } from "@/lib/cooper-history/teams";
import { SeasonRangeControl } from "./season-range-control";
import { MobileHistoryControls } from "./mobile-controls";
import { TrendChart } from "./trend-chart";
import styles from "./team-explorer.module.css";

type SeasonRange = [number, number];
type Comparison = { teams: string[]; colors: Record<string, string>; range: SeasonRange };
type Props = { teams: string[]; seasons: number[]; initialSeries: HistorySeries[]; initialRange: SeasonRange };

const alternateColors = [
  "#A04217", "#047367", "#814693", "#416098", "#795E0B", "#A33260",
  "#006390", "#546B2C", "#875645", "#5946A0", "#383D40", "#AD5253",
];

function channels(hex: string) {
  return [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
}

function mix(hex: string, toward: number, fraction: number) {
  return "#" + channels(hex).map((value) =>
    Math.round(value + (toward - value) * fraction).toString(16).padStart(2, "0"),
  ).join("").toUpperCase();
}

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((channel) => {
    const c = channel / 255;
    return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  });
  return r * .2126 + g * .7152 + b * .0722;
}

// A chart line needs 3:1 contrast against the chart's ivory surface.
const maxLineLuminance = (luminance("#FFFCF6") + .05) / 3 - .05;

function visibleSchoolColor(hex: string) {
  if (luminance(hex) <= maxLineLuminance) return hex;
  let dark = 0;
  let light = 1;
  for (let step = 0; step < 9; step++) {
    const mid = (dark + light) / 2;
    if (luminance(mix(hex, 0, mid)) > maxLineLuminance) dark = mid;
    else light = mid;
  }
  return mix(hex, 0, light);
}

function lineColors(teams: string[], previous: Record<string, string> = {}) {
  const colors: Record<string, string> = {};
  for (const team of teams) {
    if (previous[team]) colors[team] = previous[team];
  }
  for (const team of teams) {
    if (colors[team]) continue;
    const primary = visibleSchoolColor(getHistoryTeam(team).color);
    const used = Object.values(colors).map(channels);
    const separation = (color: string) => {
      const rgb = channels(color);
      return Math.min(...used.map((other) => rgb.reduce((total, value, i) => total + (value - other[i]) ** 2, 0)));
    };
    const shades = [primary, ...[.20, .38, .55, .72].flatMap((shade) => [
      mix(primary, 0, shade), mix(primary, 255, shade),
    ])].filter((shade) => luminance(shade) <= maxLineLuminance);
    const distinct = shades.find((shade) => separation(shade) >= 62 ** 2);
    colors[team] = distinct ?? alternateColors.reduce((best, shade) => separation(shade) > separation(best) ? shade : best);
  }
  return colors;
}

function writeComparison({ teams, range }: Comparison) {
  const url = new URL(window.location.href);
  url.searchParams.delete("team");
  for (const team of teams.length ? teams : ["none"]) url.searchParams.append("team", team);
  url.searchParams.set("from", String(range[0]));
  url.searchParams.set("to", String(range[1]));
  if (url.href !== window.location.href) window.history.replaceState(null, "", url);
}

function TeamPicker({ available, selected, colors, onChange }: {
  available: string[]; selected: string[]; colors: Record<string, string>; onChange: (teams: string[]) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const full = selected.length === HISTORY_TEAM_LIMIT;
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    const matches = available.filter((team) => !selected.includes(team) && team.toLowerCase().includes(term));
    if (!term) return matches;
    const priority = (team: string) => {
      const name = team.toLowerCase();
      return name === term ? 0 : name.startsWith(term) ? 1 : 2;
    };
    return matches.sort((a, b) => priority(a) - priority(b));
  }, [available, query, selected]);
  const index = Math.min(active, matches.length - 1);
  const expanded = open && !full;

  useEffect(() => {
    const menu = list.current;
    const option = menu?.children[index] as HTMLElement | undefined;
    if (!expanded || !menu || !option) return;
    if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight;
    }
  }, [expanded, index]);

  function add(team: string) {
    onChange([...selected, team]);
    setQuery("");
    setActive(0);
    setOpen(false);
  }

  return (
    <section className={styles.picker} aria-labelledby={`${id}-label`}>
      <div className={styles.pickerTop}>
        <label className={styles.heading} id={`${id}-label`} htmlFor={id}>Compare teams</label>
        <span className={styles.count}>{selected.length} / {HISTORY_TEAM_LIMIT}</span>
      </div>
      <div className={styles.pickerBody}>
        <div className={styles.field}>
          <Search size={17} aria-hidden="true" />
          <input id={id} ref={input} role="combobox" aria-autocomplete="list"
            aria-expanded={expanded} aria-controls={expanded ? `${id}-options` : undefined}
            aria-activedescendant={expanded && index >= 0 ? `${id}-option-${index}` : undefined}
            autoComplete="off" placeholder={full ? "Team limit reached" : "Search teams to add…"} disabled={full}
            value={query}
            onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onChange={(event) => { setQuery(event.target.value); setActive(0); setOpen(true); }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                const step = event.key === "ArrowDown" ? 1 : -1;
                setActive(open ? Math.max(0, Math.min(matches.length - 1, index + step)) : 0);
                setOpen(true);
              } else if (event.key === "Enter" && expanded && matches[index]) {
                event.preventDefault();
                add(matches[index]);
              } else if (event.key === "Escape") {
                setOpen(false);
              }
            }}
          />
          {expanded && (
            <ul ref={list} id={`${id}-options`} className={styles.options} role="listbox" aria-label="Available teams">
              {matches.map((team, i) => (
                <li id={`${id}-option-${i}`} role="option" aria-selected={i === index} key={team}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => add(team)}>
                  {team}<Plus size={14} aria-hidden="true" />
                </li>
              ))}
              {matches.length === 0 && <li role="presentation">No matching teams</li>}
            </ul>
          )}
        </div>
        {selected.length > 0 && (
          <ul className={styles.chips} aria-label="Selected teams">
            {selected.map((team) => (
              <li key={team}>
                <button type="button" aria-label={`Remove ${team}`} onClick={() => {
                  onChange(selected.filter((name) => name !== team));
                  if (selected.length === 1) input.current?.focus();
                }}>
                  <span aria-hidden="true" style={{ backgroundColor: colors[team] }} />{team}<X size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function RangeAverages({ series, range }: { series: HistorySeries[]; range: SeasonRange }) {
  const rows = series.map(({ team, points }) => {
    const observed = points.filter(({ season }) => season >= range[0] && season <= range[1]);
    const total = observed.reduce((sum, point) => sum + point.elo, 0);
    const peak = observed.reduce<HistorySeries["points"][number] | undefined>(
      (best, point) => !best || point.elo >= best.elo ? point : best, undefined,
    );
    return { team, count: observed.length, avg: observed.length ? total / observed.length : null, peak };
  }).sort((a, b) => (b.avg ?? -Infinity) - (a.avg ?? -Infinity) || a.team.localeCompare(b.team));

  return (
    <section className={styles.summary} aria-label="Team averages">
      <table>
        <caption className={styles.heading}>Team averages</caption>
        <thead><tr><th scope="col">Team</th><th scope="col">Average Elo</th><th scope="col">Peak Elo</th><th scope="col">Seasons rated</th></tr></thead>
        <tbody>{rows.map(({ team, count, avg, peak }) => {
          const logo = getHistoryTeam(team).logo;
          return (
            <tr key={team}>
              <th scope="row"><span>{logo && <Image alt="" src={logo} width={25} height={25} unoptimized />}{team}</span></th>
              <td>{avg?.toFixed(2) ?? "—"}</td>
              <td>{peak ? <>{peak.elo.toFixed(2)} <small>({peak.season})</small></> : "—"}</td>
              <td>{count} / {range[1] - range[0] + 1}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </section>
  );
}

export function TeamExplorer({ teams, seasons, initialSeries, initialRange }: Props) {
  const [comparison, setComparison] = useState<Comparison>(() => {
    const selected = initialSeries.map(({ team }) => team);
    return { teams: selected, colors: lineColors(selected), range: initialRange };
  });
  const current = useRef(comparison);
  const [records, setRecords] = useState(() => new Map(initialSeries.map((series) => [series.team, series])));
  const [attempt, setAttempt] = useState(0);
  const [failedRequest, setFailedRequest] = useState<string | null>(null);

  const change = useCallback((names: string[], range: SeasonRange, commit: boolean) => {
    const old = current.current;
    const sameTeams = names.length === old.teams.length && names.every((team, i) => team === old.teams[i]);
    if (!sameTeams || range[0] !== old.range[0] || range[1] !== old.range[1]) {
      if (!sameTeams) setFailedRequest(null);
      current.current = {
        teams: sameTeams ? old.teams : names,
        colors: sameTeams ? old.colors : lineColors(names, old.colors),
        range,
      };
      setComparison(current.current);
    }
    if (commit) writeComparison(current.current);
  }, []);

  useEffect(() => {
    function restore() {
      const params = new URLSearchParams(window.location.search);
      const names = getExplorerSelection(params.has("team") ? params.getAll("team") : undefined, teams);
      change(names, normalizeHistoryRange(params.get("from"), params.get("to"), seasons), false);
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [change, teams, seasons]);

  const missing = useMemo(() => comparison.teams.filter((team) => !records.has(team)), [comparison.teams, records]);
  const requestKey = JSON.stringify([missing, attempt]);
  const failed = missing.length > 0 && failedRequest === requestKey;
  useEffect(() => {
    if (!missing.length) return;
    const controller = new AbortController();
    const params = new URLSearchParams(missing.map((team) => ["team", team]));
    async function load() {
      try {
        const response = await fetch(`/api/cooper-history/series?${params}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Team history request failed");
        const { series }: { series: HistorySeries[] } = await response.json();
        const incoming = new Map(series.map((row) => [row.team, row]));
        if (!missing.every((team) => incoming.has(team))) throw new Error("Team history missing");
        if (!controller.signal.aborted) setRecords((old) => new Map([...old, ...incoming]));
      } catch {
        if (!controller.signal.aborted) setFailedRequest(requestKey);
      }
    }
    void load();
    return () => controller.abort();
  }, [missing, requestKey]);

  const series = useMemo(() => comparison.teams.flatMap((team) => records.get(team) ?? []), [comparison.teams, records]);
  const [firstSeason, lastSeason] = comparison.range;
  const period = firstSeason === lastSeason ? String(firstSeason) : `${firstSeason}–${lastSeason}`;
  const selection = comparison.teams.length < 2
    ? comparison.teams[0] ?? "No teams"
    : `${comparison.teams.length} teams`;
  return (
    <div className={styles.explorer}>
      <MobileHistoryControls label="Teams & seasons" summary={`${selection} · ${period}`}>
        <div className={styles.filters}>
          <TeamPicker available={teams} selected={comparison.teams} colors={comparison.colors}
            onChange={(names) => change(names, current.current.range, true)} />
          <div className={styles.seasons}>
            <SeasonRangeControl seasons={seasons} range={comparison.range}
              onChange={(from, to, commit) => change(current.current.teams, [from, to], commit)}
              onCommit={() => writeComparison(current.current)} />
          </div>
        </div>
      </MobileHistoryControls>
      {missing.length > 0 && (
        <p className={styles.status} role={failed ? "alert" : "status"}>
          {failed ? <>Couldn’t load team history. <button type="button" onClick={() => setAttempt((a) => a + 1)}>Try again</button></>
            : `Loading ratings for ${missing.join(", ")}…`}
        </p>
      )}
      <div className={styles.comparison}>
        {(series.length > 0 || comparison.teams.length === 0) && (
          <TrendChart series={series} range={comparison.range} colors={comparison.colors} />
        )}
        {series.length > 0 && <RangeAverages series={series} range={comparison.range} />}
      </div>
    </div>
  );
}
