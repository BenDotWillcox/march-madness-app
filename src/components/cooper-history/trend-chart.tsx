"use client";

import { Fragment, useEffect, useId, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, useActiveTooltipLabel, XAxis, YAxis } from "recharts";
import type { HistorySeries } from "@/lib/cooper-history/rankings";
import { getHistoryTeam } from "@/lib/cooper-history/teams";
import styles from "./trend-chart.module.css";

type Props = { series: HistorySeries[]; range: [number, number]; colors: Record<string, string> };
type Row = { season: number; [key: string]: number | undefined };
type Observation = HistorySeries["points"][number];

const strokes = [undefined, "9 3", "3 3", "9 3 2 3"];
const eloFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const tickFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function chartWindow(series: HistorySeries[], from: number, to: number) {
  // Keep every year on the axis. A blank team-season breaks its line, even
  // when all the other selected teams are also missing that season.
  const rows: Row[] = Array.from({ length: to - from + 1 }, (_, i) => ({ season: from + i }));
  let latestSeason = from;
  let lowestElo = Infinity;
  let highestElo = -Infinity;
  const lines = series.map(({ team, points }, index) => {
    const key = `elo${index}`; // School names can contain dots and brackets interpreted as data paths.
    const visible = points.filter(({ season }) => season >= from && season <= to);
    let peak: Observation | undefined;
    for (const point of visible) {
      rows[point.season - from][key] = point.elo;
      latestSeason = Math.max(latestSeason, point.season);
      lowestElo = Math.min(lowestElo, point.elo);
      highestElo = Math.max(highestElo, point.elo);
      if (!peak || point.elo >= peak.elo) peak = point;
    }
    const isolated = visible.filter((point, i) =>
      point !== peak && visible[i - 1]?.season !== point.season - 1 && visible[i + 1]?.season !== point.season + 1,
    );
    return { team, key, peak, isolated, dash: strokes[index % strokes.length], logo: getHistoryTeam(team).logo };
  });
  const ticks: number[] = [];
  if (Number.isFinite(lowestElo)) {
    const step = Math.max(50, Math.ceil((highestElo - lowestElo) / 5 / 50) * 50);
    const bottom = Math.floor((lowestElo - 15) / step) * step;
    const top = Math.ceil((highestElo + 15) / step) * step;
    for (let value = bottom; value <= top; value += step) ticks.push(value);
  }
  return { rows, lines, latestSeason, ticks };
}

type LineInfo = ReturnType<typeof chartWindow>["lines"][number];

function ChartSeasonSelection({ onChange }: { onChange: (year: number | null) => void }) {
  const label = useActiveTooltipLabel();
  useEffect(() => {
    onChange(typeof label === "number" ? label : null);
  }, [label, onChange]);
  return null;
}

function SeasonReadout({ row, from, to, onSelect, lines, colors }: {
  row: Row; from: number; to: number;
  onSelect: (year: number) => void; lines: LineInfo[]; colors: Props["colors"];
}) {
  const sorted = lines.map((line) => ({ ...line, value: row[line.key] })).sort((a, b) =>
    (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.team.localeCompare(b.team),
  );
  return (
    <div className={styles.readout}>
      <div className={styles.yearNavigation}>
        <button type="button" aria-label="Previous season" disabled={row.season <= from}
          onClick={() => onSelect(row.season - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
        <h4 aria-live="polite">{row.season} ratings</h4>
        <button type="button" aria-label="Next season" disabled={row.season >= to}
          onClick={() => onSelect(row.season + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <ul aria-label={`Ratings for ${row.season}`} aria-live="polite" aria-atomic="true">
        {sorted.map(({ team, dash, value }) => (
          <li key={team}>
            <svg width="24" height="8" aria-hidden="true">
              <path d="M1 4H23" fill="none" stroke={colors[team]} strokeWidth="3" strokeDasharray={dash} />
            </svg>
            <span>{team}</span>
            <strong>{value === undefined ? <><span aria-hidden="true">—</span><span className="sr-only">No rating</span></> : eloFormat.format(value)}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TrendChart({ series, range: [from, to], colors }: Props) {
  const heading = useId();
  const [chartYear, setChartYear] = useState<number | null>(null);
  const [steppedYear, setSteppedYear] = useState<number | null>(null);
  const selected = steppedYear === null ? null : Math.max(from, Math.min(to, steppedYear));
  const { rows, lines, latestSeason, ticks } = useMemo(() => chartWindow(series, from, to), [series, from, to]);
  const row = rows[(selected ?? chartYear ?? latestSeason) - from] ?? rows[latestSeason - from];

  return (
    <section className={styles.panel} aria-labelledby={heading}>
      <header className={styles.header}>
        <h3 id={heading}>Season-ending Elo</h3>
        <span>{from === to ? from : `${from}–${to}`}</span>
      </header>
      {ticks.length ? (
        <>
          <p className={styles.guide}>Markers show each team’s peak in this range. Hover, tap, or use the left and right arrow keys to inspect a season.</p>
          <div className={styles.plot}
            onPointerMoveCapture={() => { if (selected !== null) setSteppedYear(null); }}
            onPointerDownCapture={() => { if (selected !== null) setSteppedYear(null); }}
            onKeyDownCapture={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              event.stopPropagation();
              setSteppedYear(Math.max(from, Math.min(to, row.season + (event.key === "ArrowLeft" ? -1 : 1))));
            }}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 540, height: 300 }}>
              <LineChart data={rows} accessibilityLayer aria-label="Season-ending Cooper Elo chart"
                margin={{ top: 16, right: 15, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="#dbd9ca" strokeDasharray="4 4" />
                <XAxis dataKey="season" tickLine={false} axisLine={{ stroke: "#b0b5a5" }}
                  tick={{ fontSize: 11, fill: "#48584a" }} tickMargin={9} minTickGap={24}
                  interval="preserveStartEnd" padding={{ left: 10, right: 10 }} />
                <YAxis domain={[ticks[0], ticks[ticks.length - 1]]} ticks={ticks} tickLine={false} axisLine={false}
                  width={50} tick={{ fontSize: 11, fill: "#48584a" }} tickFormatter={tickFormat.format} />
                {selected !== null && <ReferenceLine x={selected} stroke="#727d6c" strokeDasharray="3 3" />}
                {lines.map(({ team, key, dash, peak, isolated, logo }) => (
                  <Fragment key={team}>
                    <Line dataKey={key} name={team} type="linear" stroke={colors[team]} strokeWidth={2.5}
                      strokeDasharray={dash} connectNulls={false} dot={false} activeDot={selected === null && { r: 4 }} isAnimationActive={false} />
                    {isolated.map(({ season, elo }) => (
                      <ReferenceDot key={season} data-isolated-team={team} x={season} y={elo}
                        r={3.5} fill={colors[team]} stroke="#fffcf6" strokeWidth={1} />
                    ))}
                    {peak && (
                      <ReferenceDot x={peak.season} y={peak.elo} shape={({ cx, cy }: { cx: number; cy: number }) => (
                        <g transform={`translate(${cx} ${cy})`} data-peak-team={team}>
                          <title>{`${team} peak, ${peak.season}, ${eloFormat.format(peak.elo)} Elo`}</title>
                          <circle r={logo ? 10 : 4.5} fill={logo ? "#fffcf6" : colors[team]} stroke={colors[team]} strokeWidth={1.5} />
                          {logo && <image href={logo} x={-7.5} y={-7.5} width={15} height={15} />}
                        </g>
                      )} />
                    )}
                  </Fragment>
                ))}
                <Tooltip active defaultIndex={latestSeason - from}
                  cursor={selected === null && { stroke: "#727d6c", strokeWidth: 1, strokeDasharray: "3 3" }}
                  isAnimationActive={false} content={() => null} />
                <ChartSeasonSelection onChange={setChartYear} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <SeasonReadout row={row} from={from} to={to} onSelect={setSteppedYear} lines={lines} colors={colors} />
        </>
      ) : (
        <p className={styles.empty}>{series.length
          ? "The selected teams have no recorded ratings in this season range."
          : "Add a team to see its rating history."}</p>
      )}
    </section>
  );
}
