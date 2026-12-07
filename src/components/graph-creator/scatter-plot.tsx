"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatGraphValue, type GraphMetric, type GraphTeam } from "@/lib/graph-creator/metrics";
import { getTeamLogoPath } from "@/lib/team-logo";
import styles from "./scatter-plot.module.css";

export type GraphPoint = { team: GraphTeam; x: number; y: number };

function axisScale(values: number[], tickCount: number, metric: GraphMetric) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const integer = metric.unit === "rank" || metric.unit === "games";
  const ranked = metric.unit === "rank" || metric.unit === "avg rank";
  const padding = min === max ? Math.max(integer ? 1 : 0.5, Math.abs(min) * .035) : (max - min) * .045;
  const low = ranked ? Math.max(1, min - padding)
    : integer || metric.unit === "%" ? Math.max(0, min - padding) : min - padding;
  const high = max + padding;
  const rough = (high - low) / tickCount;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const intervals = [1, 1.5, 2, 2.5, 5, 10].map(n => n * magnitude)
    .filter(n => !integer || Number.isInteger(n));
  const step = intervals.reduce((best, n) => Math.abs(Math.log(n / rough)) < Math.abs(Math.log(best / rough)) ? n : best, intervals[0] ?? 1);
  const ticks: number[] = [];
  for (let i = Math.ceil(low / step); i <= Math.floor(high / step); i++) {
    ticks.push(Number((i * step).toPrecision(12)));
  }
  if (ranked && low === 1 && ticks[0] !== 1) ticks.unshift(1);
  function fraction(value: number) {
    const ascending = (value - low) / (high - low);
    return metric.lowerIsBetter ? 1 - ascending : ascending;
  }
  return { ticks, fraction };
}

function TeamMark({ point, x, y, size, selected }: { point: GraphPoint; x: number; y: number; size: number; selected: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <g transform={`translate(${x} ${y})`} data-graph-team={point.team.id}>
      {selected && <circle className={styles.halo} r={size * .72} />}
      {failed ? <>
        <circle r={size / 2} fill="#e4e9e4" />
        <text textAnchor="middle" dominantBaseline="central" fill="#273c32" fontSize={size * .48} fontWeight="700">
          {point.team.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("")}
        </text>
      </> : <image x={-size / 2} y={-size / 2} width={size} height={size}
        href={getTeamLogoPath(point.team.name)} onError={() => setFailed(true)} />}
    </g>
  );
}

function axisTitleLines(metric: GraphMetric, width: number, compact: boolean) {
  const nameWithUnit = metric.unit === "rank" && /rank/i.test(metric.label) ? metric.label
    : metric.label.endsWith("points per 100") ? metric.label + " possessions"
    : `${metric.label} (${metric.unit})`;
  const label = metric.lowerIsBetter ? nameWithUnit + " · lower is better" : nameWithUnit;
  if (label.length * (compact ? 6.6 : 7.4) <= width) return [label];
  const words = label.split(" ");
  let split = 1;
  for (let i = 2; i < words.length; i++) {
    if (Math.abs(words.slice(0, i).join(" ").length - label.length / 2) >=
      Math.abs(words.slice(0, split).join(" ").length - label.length / 2)) break;
    split = i;
  }
  return [words.slice(0, split).join(" "), words.slice(split).join(" ")];
}

export function ScatterPlot({ points, xMetric, yMetric }: { points: GraphPoint[]; xMetric: GraphMetric; yMetric: GraphMetric }) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 440 });
  const [pinnedId, setPinnedId] = useState("");
  const [hoverId, setHoverId] = useState("");
  const byName = useMemo(() => [...points].sort((a, b) => a.team.name.localeCompare(b.team.name)), [points]);
  const active = points.find(p => p.team.id === (hoverId || pinnedId));

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth, height = element.clientHeight;
      if (width > 0 && height > 0) {
        setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(() => {
    if (!points.length) return null;
    const compact = size.width < 500;
    const yTitle = axisTitleLines(yMetric, size.height - 83, compact);
    const rankGutter = compact && yMetric.unit === "rank" ? 12 : 0;
    const left = (compact ? 47 : 65) + rankGutter + (yTitle.length - 1) * 14;
    const right = size.width - (compact ? 13 : 22);
    const xTitle = axisTitleLines(xMetric, right - left, compact);
    const top = compact ? 13 : 18, bottom = size.height - (compact ? 49 : 54) - (xTitle.length - 1) * 14;
    const width = Math.max(1, right - left), height = Math.max(1, bottom - top);
    const xScale = axisScale(points.map(p => p.x), Math.min(10, Math.max(3, Math.floor(width / 70))), xMetric);
    const yScale = axisScale(points.map(p => p.y), Math.min(8, Math.max(3, Math.floor(height / 50))), yMetric);
    const marker = Math.min(compact ? 24 : 33, Math.max(8, Math.sqrt(width * height / points.length) * .49));
    const inset = marker / 2 + 2;
    const px = (v: number) => left + inset + xScale.fraction(v) * (width - inset * 2);
    const py = (v: number) => bottom - inset - yScale.fraction(v) * (height - inset * 2);
    return { left, right, top, bottom, marker, px, py, xScale, yScale, xTitle, yTitle };
  }, [points, xMetric, yMetric, size]);

  function hit(svg: SVGSVGElement, clientX: number, clientY: number) {
    if (!layout) return "";
    const rect = svg.getBoundingClientRect();
    const x = (clientX - rect.left) * size.width / rect.width;
    const y = (clientY - rect.top) * size.height / rect.height;
    let closest = "", distance = Math.max(13, layout.marker * .8) ** 2;
    for (const point of points) {
      const d = (layout.px(point.x) - x) ** 2 + (layout.py(point.y) - y) ** 2;
      if (d <= distance) { distance = d; closest = point.team.id; }
    }
    return closest;
  }

  return (
    <div className={styles.scatter}>
      <div ref={frame} className={styles.frame}>
        {layout && <svg className={styles.plot} viewBox={`0 0 ${size.width} ${size.height}`} role="img" aria-label="Team scatterplot"
          onPointerMove={e => { if (e.pointerType !== "touch") setHoverId(hit(e.currentTarget, e.clientX, e.clientY)); }}
          onPointerLeave={() => setHoverId("")}
          onClick={e => { setPinnedId(hit(e.currentTarget, e.clientX, e.clientY)); setHoverId(""); }}>
          <title>{`${yMetric.label} versus ${xMetric.label} for ${points.length} teams`}</title>
          <desc>{`${xMetric.label} ${xMetric.lowerIsBetter ? "decreases" : "increases"} to the right. ${yMetric.label} ${yMetric.lowerIsBetter ? "decreases" : "increases"} toward the top. Choose a team below the chart to read its values.`}</desc>
          {layout.xScale.ticks.map(tick => <g key={tick}>
            <line x1={layout.px(tick)} x2={layout.px(tick)} y1={layout.top} y2={layout.bottom} className={tick === 0 ? styles.zero : styles.grid} />
            <text x={layout.px(tick)} y={layout.bottom + 18} textAnchor="middle" className={styles.tick}>{xMetric.unit === "rank" ? `#${tick}` : tick}</text>
          </g>)}
          {layout.yScale.ticks.map(tick => <g key={tick}>
            <line x1={layout.left} x2={layout.right} y1={layout.py(tick)} y2={layout.py(tick)} className={tick === 0 ? styles.zero : styles.grid} />
            <text x={layout.left - 8} y={layout.py(tick)} dy=".32em" textAnchor="end" className={styles.tick}>{yMetric.unit === "rank" ? `#${tick}` : tick}</text>
          </g>)}
          <path d={`M${layout.left} ${layout.top}V${layout.bottom}H${layout.right}`} className={styles.axes} />
          <text transform={`translate(${(layout.left + layout.right) / 2} ${size.height - 7 - (layout.xTitle.length - 1) * 14})`} textAnchor="middle" className={styles.axisTitle}>
            {layout.xTitle.map((line, n) => <tspan key={n} x={0} dy={n === 0 ? 0 : 14}>{line}</tspan>)}
          </text>
          <text transform={`translate(13 ${(layout.top + layout.bottom) / 2}) rotate(-90)`} textAnchor="middle" className={styles.axisTitle}>
            {layout.yTitle.map((line, n) => <tspan key={n} x={0} dy={n === 0 ? 0 : 14}>{line}</tspan>)}
          </text>
          {points.map(point => point !== active && <TeamMark key={point.team.id} point={point} x={layout.px(point.x)} y={layout.py(point.y)} size={layout.marker} selected={false} />)}
          {active && <TeamMark key={active.team.id} point={active} x={layout.px(active.x)} y={layout.py(active.y)} size={Math.max(layout.marker, 22)} selected />}
        </svg>}
      </div>
      <div className={styles.readout}>
        <label className={styles.teamField}><span>Inspect team</span>
          <select aria-label="Inspect team" value={active?.team.id ?? ""} onChange={e => { setHoverId(""); setPinnedId(e.target.value); }}>
            <option value="">Choose a team</option>
            {byName.map(p => <option key={p.team.id} value={p.team.id}>{p.team.name}</option>)}
          </select>
        </label>
        <div className={styles.measure}><span>{xMetric.label}</span><strong>{active ? formatGraphValue(xMetric, active.x) : "—"}</strong></div>
        <div className={styles.measure}><span>{yMetric.label}</span><strong>{active ? formatGraphValue(yMetric, active.y) : "—"}</strong></div>
      </div>
    </div>
  );
}
