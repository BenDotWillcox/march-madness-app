"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { graphMetrics, type GraphMetric, type GraphTeam } from "@/lib/graph-creator/metrics";
import { ScatterPlot, type GraphPoint } from "./scatter-plot";
import { ncaaReportLabel, torvikReportLabel } from "@/lib/metrics/team-season";
import { CommitteeSourceNote } from "@/components/teams/metrics-view-switch";
import type { CommitteeSourceInfo } from "@/lib/schema/team";
import styles from "./graph-creator.module.css";

const metricGroups = Array.from(new Set(graphMetrics.map(metric => metric.group)));

function MetricPicker({ axis, metric, onChange }: {
  axis: "X" | "Y";
  metric: GraphMetric;
  onChange: (metric: GraphMetric) => void;
}) {
  return (
    <label className={styles.field}>
      <span>{axis} axis</span>
      <span className={styles.selectWrap}>
        <select aria-label={axis + " axis"} value={metric.key} onChange={event => {
          const selected = graphMetrics.find(option => option.key === event.target.value);
          if (selected) onChange(selected);
        }}>
          {metricGroups.map(group => (
            <optgroup key={group} label={group}>
              {graphMetrics.filter(option => option.group === group).map(option =>
                <option key={option.key} value={option.key}>{option.label}</option>)}
            </optgroup>
          ))}
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </span>
    </label>
  );
}

export function GraphCreator({ teams, committeeSource }: { teams: GraphTeam[]; committeeSource?: CommitteeSourceInfo }) {
  const [xMetric, setXMetric] = useState(() => graphMetrics.find(metric => metric.key === "pace")!);
  const [yMetric, setYMetric] = useState(() => graphMetrics.find(metric => metric.key === "net")!);
  const [selected, setSelected] = useState<string[]>([]);
  const [limitEnabled, setLimitEnabled] = useState(false);
  const [cutoffText, setCutoffText] = useState("50");
  const cutoff = Number(cutoffText);
  const invalidLimit = limitEnabled && (!Number.isSafeInteger(cutoff) || cutoff < 1);
  const conferences = useMemo(() => Array.from(new Set(teams.map(team => team.conference).filter(Boolean))).sort(), [teams]);
  const { points, missingMetrics } = useMemo(() => {
    const points: GraphPoint[] = [];
    let missingMetrics = 0;
    for (const team of teams) {
      if (invalidLimit || (selected.length && !selected.includes(team.conference))) continue;
      if (limitEnabled && (team.netRank === null || team.netRank > cutoff)) continue;
      const x = team.values[xMetric.key];
      const y = team.values[yMetric.key];
      if (typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y)) {
        points.push({ team, x, y });
      } else {
        missingMetrics++;
      }
    }
    return { points, missingMetrics };
  }, [teams, selected, limitEnabled, cutoff, invalidLimit, xMetric, yMetric]);

  const usesTorvik = xMetric.source === "torvik" || yMetric.source === "torvik";
  const usesCommittee = xMetric.source === "committee" || yMetric.source === "committee";
  const torvikAsOf = teams.find(team => team.torvikAsOf)?.torvikAsOf;
  const usesNcaa = limitEnabled || xMetric.source === "ncaa" || yMetric.source === "ncaa";
  const ncaaTeam = teams.find(team => team.ncaaAsOf);
  const conferenceLabel = selected.length === 0 ? "All conferences"
    : selected.length <= 2 ? selected.join(" + ") : selected.length + " conferences";

  function toggleConference(name: string) {
    setSelected(current => current.includes(name) ? current.filter(value => value !== name) : [...current, name]);
  }

  return (
    <section className={styles.panel} aria-label="Graph Creator" data-court-surface>
      <div className={styles.controls}>
        <MetricPicker axis="X" metric={xMetric} onChange={setXMetric} />
        <MetricPicker axis="Y" metric={yMetric} onChange={setYMetric} />
        <div className={styles.field}>
          <span id="conference-label">Conferences</span>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className={styles.conferenceTrigger} aria-labelledby="conference-label conference-selection">
              <span id="conference-selection">{conferenceLabel}</span><ChevronDown size={15} aria-hidden="true" />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className={styles.menu} aria-label="Filter conferences" align="start" sideOffset={4} collisionPadding={8}>
                <DropdownMenu.CheckboxItem checked={selected.length === 0} onCheckedChange={() => setSelected([])}
                  onSelect={event => event.preventDefault()} className={styles.option}>
                  <DropdownMenu.ItemIndicator><Check size={16} /></DropdownMenu.ItemIndicator>All conferences
                </DropdownMenu.CheckboxItem>
                <DropdownMenu.Separator className={styles.separator} />
                {conferences.map(name => (
                  <DropdownMenu.CheckboxItem key={name} checked={selected.includes(name)}
                    onCheckedChange={() => toggleConference(name)} onSelect={event => event.preventDefault()} className={styles.option}>
                    <DropdownMenu.ItemIndicator><Check size={16} /></DropdownMenu.ItemIndicator>{name}
                  </DropdownMenu.CheckboxItem>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
        <div className={styles.field}>
          <span>NCAA NET rank</span>
          <div className={styles.limit}>
            <label className={styles.switchLabel}>
              <input type="checkbox" role="switch" aria-label="Only top NET teams" checked={limitEnabled}
                onChange={event => setLimitEnabled(event.target.checked)} />
              <span className={styles.switchTrack} aria-hidden="true" />Top
            </label>
            <input className={styles.number} type="number" inputMode="numeric" min={1} step={1}
              aria-label="Maximum NET rank" disabled={!limitEnabled} value={cutoffText}
              aria-invalid={invalidLimit || undefined} aria-describedby={invalidLimit ? "graph-empty" : undefined}
              onChange={event => setCutoffText(event.target.value)} />
          </div>
        </div>
      </div>
      <div className={styles.canvas}>
        <header className={styles.plotHeading}>
          <h2>{yMetric.label} <span>vs.</span> {xMetric.label}</h2>
          <p role="status">{points.length} {points.length === 1 ? "team" : "teams"}</p>
        </header>
        {points.length > 0 ? <ScatterPlot points={points} xMetric={xMetric} yMetric={yMetric} />
          : <div className={styles.empty} id="graph-empty">
            {invalidLimit ? "Enter a whole-number NET rank of 1 or more."
              : missingMetrics ? "No teams in this selection have values for both metrics."
              : "No teams match these filters."}
          </div>}
        {((missingMetrics > 0 && points.length > 0) || usesTorvik || usesNcaa || usesCommittee) && (
          <footer className={styles.footnote}>
            {usesNcaa && <p>{ncaaTeam?.ncaaAsOf ? ncaaReportLabel(ncaaTeam.ncaaAsOf, ncaaTeam.ncaaGamesThrough) : "Awaiting this season’s NCAA team sheet."}</p>}
            {missingMetrics > 0 && points.length > 0 && <p>{missingMetrics} {missingMetrics === 1 ? "team is" : "teams are"} missing one or both metrics.</p>}
            {usesTorvik && <p>{torvikAsOf ? torvikReportLabel(torvikAsOf) : "Awaiting this season’s Torvik ratings."}</p>}
            {usesCommittee && <CommitteeSourceNote info={committeeSource} />}
          </footer>
        )}
      </div>
    </section>
  );
}
