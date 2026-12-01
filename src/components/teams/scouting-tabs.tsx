"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Tooltip } from "radix-ui";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { TeamScouting } from "@/lib/scouting/team-scouting";
import styles from "./scouting-tabs.module.css";

type Player = NonNullable<TeamScouting["rotation"]>[number];
type Unit = NonNullable<TeamScouting["lineups"]>[number];
type Value = number | null | undefined;

function number(value: Value, decimals = 1) {
  return value == null ? "—" : value.toFixed(decimals);
}

function signed(value: Value, decimals = 1) {
  if (value == null) return "—";
  return value > 0 ? `+${number(value, decimals)}` : number(value, decimals);
}

function height(inches: Value, decimals = 0) {
  if (inches == null) return "—";
  const rounded = Number(inches.toFixed(decimals));
  return `${Math.floor(rounded / 12)}′ ${(rounded % 12).toFixed(decimals)}″`;
}

function formattedDate(iso: string | null | undefined) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.valueOf())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short", day: "numeric", timeZone: iso.length === 10 ? "UTC" : "America/Chicago",
  });
}

function Empty({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}

function Mark({ children, label, tip }: { children: ReactNode; label: string; tip: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip.Root open={open} onOpenChange={setOpen}>
      <Tooltip.Trigger className={styles.marker} type="button" aria-label={label}
        onClick={(event) => { event.preventDefault(); setOpen(true); }}>
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className={styles.tooltip} sideOffset={5} collisionPadding={12}>
          {tip}
          <Tooltip.Arrow className={styles.arrow} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function PlayerName({ player, starterTip }: { player: Player; starterTip: string }) {
  return (
    <>
      <div className={styles.playerName}>
        <span>{player.name}</span>
        {player.isNew && <Mark label={`${player.name}, new this season`} tip="On this season’s roster and absent from this team’s previous-season roster.">*</Mark>}
        {player.minutesDoubled && (
          <Mark label={`${player.name}, minutes doubled`}
            tip={`Averaged ${number(player.lastFiveMpg)} minutes in the last five team games, at least double the full-season average of ${number(player.minutesPerGame)}.`}>↑</Mark>
        )}
      </div>
      <div className={styles.playerMeta}>
        {[player.jersey && `#${player.jersey}`, player.position, player.heightInches != null && height(player.heightInches)].filter(Boolean).join(" · ")}
        {player.isStarter && <Mark label={`${player.name}, starter`} tip={starterTip}>Starter</Mark>}
      </div>
    </>
  );
}

function Rotation({ data }: { data: TeamScouting | null }) {
  if (!data?.rotation) return <Empty>Player rotation data is unavailable for this team and season.</Empty>;
  const players = data.rotation;
  if (!players.length) return <Empty>No players have reached five minutes per game this season.</Empty>;
  const lastGame = formattedDate(data.lastGameDate);
  const starterTip = `Started the last recorded game${lastGame ? ` on ${lastGame}` : ""}.`;
  return (
    <Tooltip.Provider delayDuration={180}>
      <div className={styles.panelHeader}>
        <div>
          <h3>Season rotation</h3>
          <p>{players.length} players averaging at least 5 minutes per game.</p>
        </div>
        <div className={styles.legend}>
          <span><i aria-hidden="true" /> Last-game starter</span>
          <span><b>*</b> New this season</span>
          <span><b>↑</b> Minutes doubled</span>
        </div>
      </div>
      <div className={styles.scroll} role="region" aria-label="Player rotation table" tabIndex={0}>
        <table className={styles.table}>
          <thead><tr><th scope="col">Player</th><th scope="col">MPG</th><th scope="col">Last 5 MPG</th><th scope="col">PPG</th><th scope="col">RPG</th><th scope="col">APG</th><th scope="col">3PM / 3PA</th></tr></thead>
          <tbody>{players.map((p) => (
            <tr key={p.id} data-starter={p.isStarter || undefined} title={p.isStarter ? starterTip : undefined}>
              <th scope="row"><PlayerName player={p} starterTip={starterTip} /></th>
              <td className={styles.keyNumber}>{number(p.minutesPerGame)}</td>
              <td>{number(p.lastFiveMpg)}</td><td>{number(p.pointsPerGame)}</td>
              <td>{number(p.reboundsPerGame)}</td><td>{number(p.assistsPerGame)}</td>
              <td>{number(p.threesMadePerGame)} / {number(p.threesAttemptedPerGame)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p className={styles.note}>3PM / 3PA shows three-pointers made and attempted per game. Last 5 MPG includes games the player sat out.</p>
    </Tooltip.Provider>
  );
}

function UnitCard({ label, unit, value, measure }: {
  label: string; unit: Unit; value: string; measure: string;
}) {
  return (
    <div className={styles.unitCard}>
      <h5>{label}</h5>
      <div className={styles.readout}><strong>{value}</strong> <span>{measure}</span></div>
      <p>{unit.names.join(" · ")}</p>
      <small>{number(unit.minutes)} min together · {number(unit.possessions, 0)} offensive possessions{unit.plusMinus != null && ` · ${signed(unit.plusMinus, 0)} +/−`}</small>
    </div>
  );
}

const RANGE_METRICS = {
  pace: { title: "Pace", low: "Slowest", high: "Fastest", unit: "possessions / 40", rangeUnit: "possessions / 40" },
  avgHeightInches: { title: "Height", low: "Shortest", high: "Tallest", unit: "average height", rangeUnit: "inches" },
  threePct: { title: "3P shooting", low: "Lowest 3P%", high: "Highest 3P%", unit: "3P%", rangeUnit: "percentage points" },
} as const;
type RangeMetric = keyof typeof RANGE_METRICS;

function Versatility({ units }: { units: Unit[] }) {
  const [metric, setMetric] = useState<RangeMetric>("pace");
  const settings = RANGE_METRICS[metric];
  const candidates = units.filter((u) => u[metric] != null && (metric !== "threePct" || (u.threeAttempts ?? 0) >= 10))
    .sort((a, b) => a[metric]! - b[metric]!);
  const low = candidates[0];
  const high = candidates[candidates.length - 1];
  const format = (value: Value) => metric === "avgHeightInches" ? height(value, 1) : number(value);
  return (
    <section className={styles.group}>
      <div className={styles.panelHeader}>
        <div><h4>Lineup versatility</h4>
          <p>{metric === "threePct" ? "At least 50 offensive possessions and 10 three-point attempts per unit." :
            metric === "avgHeightInches" ? "At least 50 offensive possessions and known heights for all five players." :
            "At least 50 offensive possessions per unit."}</p>
        </div>
        <div className={styles.segment} role="group" aria-label="Lineup comparison metric">
          {(Object.keys(RANGE_METRICS) as RangeMetric[]).map((key) => (
            <button type="button" key={key} aria-pressed={key === metric} onClick={() => setMetric(key)}>{RANGE_METRICS[key].title}</button>
          ))}
        </div>
      </div>
      {candidates.length < 2 ? <Empty>Two qualifying lineups are needed to compare {settings.title.toLowerCase()}.</Empty> : (
        <>
          <div className={styles.rangeBand}><span>{settings.title} range</span><strong>{number(high[metric]! - low[metric]!)} {settings.rangeUnit}</strong></div>
          {high[metric] === low[metric] ? <p className={styles.note}>All qualifying units are tied at {format(low[metric])} {settings.unit}.</p> : (
            <div className={styles.cardGrid}>
              <UnitCard label={settings.low} unit={low} value={format(low[metric])} measure={settings.unit} />
              <UnitCard label={settings.high} unit={high} value={format(high[metric])} measure={settings.unit} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

type LineupData = Pick<TeamScouting, "lineups" | "lineupsFetchedAt">;
type TeamKey = { teamId: string; season: number; activeSeason: boolean };

function Lineups({ data, teamId, season, activeSeason }: { data: TeamScouting | null } & TeamKey) {
  const [all, setAll] = useState(false);
  const [order, setOrder] = useState<"minutes" | "netRating" | "plusMinus">("minutes");
  const [updated, setUpdated] = useState<LineupData | null>(null);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const current = updated ?? data;
  const fetchedAt = current?.lineupsFetchedAt;
  const hasLineups = current?.lineups != null;

  // This panel mounts only while its tab is open. The server deduplicates team requests.
  useEffect(() => {
    if (!activeSeason || (hasLineups && fetchedAt && Date.now() - Date.parse(fetchedAt) < 7 * 86_400_000)) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      try {
        const response = await fetch(`/api/teams/${encodeURIComponent(teamId)}/lineups?season=${season}`,
          { method: "POST", cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const result: LineupData & { queued: boolean } = await response.json();
        if (controller.signal.aborted) return;
        setFailed(false);
        if (result.lineups != null) setUpdated(result);
        setMessage(result.queued ? "Lineup refresh queued." : result.lineups == null ? "Lineup data is unavailable for this team and season." : "");
        if (result.queued) timer = setTimeout(refresh, 45_000);
      } catch {
        if (controller.signal.aborted) return;
        setFailed(true);
        setMessage("Lineup data could not be refreshed.");
      }
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [teamId, season, activeSeason, fetchedAt, hasLineups, attempt]);

  const status = <div className={styles.refresh} role="status">{message}
    {failed && <button type="button" className={styles.more} onClick={() => setAttempt(attempt + 1)}>Retry</button>}
  </div>;
  if (!current?.lineups) {
    return message ? status : <Empty>{activeSeason ? "Checking lineup data…" : "Five-player lineup data is unavailable for this team and season."}</Empty>;
  }
  const units = current.lineups;
  if (!units.length) return <>{message && status}<Empty>No five-player units have been recorded for this team and season.</Empty></>;
  const qualified = units.filter((u) => (u.possessions ?? 0) >= 50);
  const byNet = qualified.filter((u) => u.netRating != null).sort((a, b) => b.netRating! - a.netRating!);
  const best = byNet[0];
  const ordered = order === "netRating" ? byNet : order === "plusMinus"
    ? qualified.filter((u) => u.plusMinus != null).sort((a, b) => b.plusMinus! - a.plusMinus!)
    : units;
  const date = formattedDate(fetchedAt);
  return (
    <div className={styles.stack}>
      {message && status}
      <section className={styles.group}>
        <div className={styles.panelHeader}><div><h3>Five-player lineups</h3>
          <p>{units.length} recorded units{date && ` · Updated ${date}`}. Best net rating requires 50 offensive possessions.</p>
        </div></div>
        <div className={styles.cardGrid}>
          <UnitCard label="Most used" unit={units[0]} value={number(units[0].minutes)} measure="minutes" />
          {best ? <UnitCard label="Best net rating" unit={best} value={signed(best.netRating)} measure="points per 100 possessions" /> :
            <div className={styles.unitCard}><h5>Best net rating</h5><p>No rated lineup has reached 50 offensive possessions yet.</p></div>}
        </div>
      </section>
      <Versatility units={qualified} />
      <section className={styles.group}>
        <div className={styles.panelHeader}><div><h4>Lineup table</h4>
          <p>+/− is the scoring margin while these five played. Offense, defense and net are per 100 possessions.</p>
        </div>
          <label className={styles.order}>Order by
            <select value={order} onChange={event => { setOrder(event.target.value as typeof order); setAll(false); }}>
              <option value="minutes">Minutes together</option>
              <option value="netRating">Net rating (50+ poss.)</option>
              <option value="plusMinus">Raw +/− (50+ poss.)</option>
            </select>
          </label>
        </div>
        {!ordered.length ? <Empty>No lineups meet this ranking’s sample requirement.</Empty> : (
        <div className={styles.scroll} role="region" aria-label="Five-player lineup table" tabIndex={0}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Lineup</th><th scope="col">Min</th><th scope="col">Poss</th><th scope="col">+/−</th><th scope="col">Off</th><th scope="col">Def</th><th scope="col">Net</th><th scope="col">Pace</th><th scope="col">3P%</th></tr></thead>
            <tbody>{(all ? ordered : ordered.slice(0, 5)).map((unit) => (
              <tr key={unit.id}><th scope="row" className={styles.lineupNames}>{unit.names.join(" · ")}</th>
                <td>{number(unit.minutes)}</td><td>{number(unit.possessions, 0)}</td><td>{signed(unit.plusMinus, 0)}</td>
                <td>{number(unit.offensiveRating)}</td><td>{number(unit.defensiveRating)}</td><td>{signed(unit.netRating)}</td>
                <td>{number(unit.pace)}</td><td>{number(unit.threePct)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>)}
        {ordered.length > 5 && <button type="button" className={styles.more} aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show top five" : `Show all ${ordered.length} lineups`}
        </button>}
      </section>
    </div>
  );
}

function Scoring({ data }: { data: TeamScouting | null }) {
  const profile = data?.scoring;
  if (!profile || profile.games < 1) return <Empty>Scoring breakdowns are unavailable for this team and season.</Empty>;
  const rows = [
    ["Points in the paint", profile.offense.paintPerGame, profile.defense.paintPerGame],
    ["Fast-break points", profile.offense.fastBreakPerGame, profile.defense.fastBreakPerGame],
    ["Points off turnovers", profile.offense.offTurnoversPerGame, profile.defense.offTurnoversPerGame],
  ] as const;
  const max = Math.max(1, ...rows.flatMap(([, off, def]) => [off ?? 0, def ?? 0]));
  return (
    <section className={styles.group}>
      <div className={styles.panelHeader}><div><h3>How they score</h3><p>Season averages across {profile.games} {profile.games === 1 ? "game" : "games"}.</p></div></div>
      <div className={styles.statGrid}>
        {([
          ["Points scored", profile.offense.pointsPerGame, "per game"],
          ["Points allowed", profile.defense.pointsPerGame, "per game"],
          ["Pace", profile.pace, "possessions per 40 minutes"],
        ] as const).map(([label, value, unit]) => (
          <div className={styles.stat} key={label}><h4>{label}</h4><strong>{number(value)}</strong><small>{unit}</small></div>
        ))}
      </div>
      <table className={styles.bars}>
        <caption className={styles.srOnly}>Points per game by scoring category</caption>
        <thead><tr><th scope="col">Points per game</th><th scope="col">Team</th><th scope="col">Opponent</th></tr></thead>
        <tbody>{rows.map(([label, offense, defense]) => (
          <tr key={label}><th scope="row">{label}</th>{[offense, defense].map((value, i) => (
            <td key={i}><strong>{number(value)}</strong><span className={styles.track} aria-hidden="true">
              <i data-opponent={i === 1 || undefined} style={{ width: `${(value ?? 0) / max * 100}%` }} />
            </span></td>
          ))}</tr>
        ))}</tbody>
      </table>
      <p className={styles.note}>A basket can count in several categories, such as a fast-break layup after a steal.</p>
    </section>
  );
}

export function ScoutingTabs({ data, children, teamId, season, activeSeason }: { data: TeamScouting | null; children: ReactNode } & TeamKey) {
  return (
    <Tabs defaultValue="core" className={styles.tabs}>
      <TabsList className={styles.tabList} aria-label="Team sheet sections">
        <TabsTrigger value="core">Core Metrics</TabsTrigger>
        <TabsTrigger value="rotation">Rotation</TabsTrigger>
        <TabsTrigger value="lineups">Lineup Data</TabsTrigger>
        <TabsTrigger value="scoring">How They Score</TabsTrigger>
      </TabsList>
      <TabsContent value="core" className={styles.core}>{children}</TabsContent>
      <TabsContent value="rotation"><Rotation data={data} /></TabsContent>
      <TabsContent value="lineups"><Lineups data={data} teamId={teamId} season={season} activeSeason={activeSeason} /></TabsContent>
      <TabsContent value="scoring"><Scoring data={data} /></TabsContent>
    </Tabs>
  );
}
