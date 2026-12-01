"use client";

import { useMemo, useState } from "react";
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { Button } from "@/components/ui/button";
import {
  createRadarBounds,
  normalizeRadarToPercent,
  radarMetricGroups,
  type RadarMetricKey,
} from "@/lib/metrics/rating-normalization";
import type { Team } from "@/lib/schema/team";
import { teamColorInk } from "@/lib/team-color";
import { useMobileLayout } from "@/components/ui/use-mobile-layout";
import styles from "./compare-desktop.module.css";

type DirectCompareRadarProps = {
  teams: Team[];
  teamA: Team;
  teamB: Team;
};

type CompareMode = "like-for-like" | "counterpart";

type RadarMetricMeta = {
  label: string;
  higherIsBetter: boolean;
};

const counterpartPairs: Array<{
  offenseKey: RadarMetricKey;
  offenseLabel: string;
  defenseKey: RadarMetricKey;
  defenseLabel: string;
}> = [
  { offenseKey: "twoFgPct", offenseLabel: "2FG%", defenseKey: "twoFgPctD", defenseLabel: "2FG%D" },
  { offenseKey: "threeFgPct", offenseLabel: "3FG%", defenseKey: "threeFgPctD", defenseLabel: "3FG%D" },
  { offenseKey: "ftRate", offenseLabel: "FTRate", defenseKey: "ftRateD", defenseLabel: "FTRateD" },
  { offenseKey: "threePRate", offenseLabel: "3PRate", defenseKey: "threePRateD", defenseLabel: "3PRateD" },
  { offenseKey: "eFgPct", offenseLabel: "eFG%", defenseKey: "eFgPctD", defenseLabel: "eFG%D" },
  { offenseKey: "aRate", offenseLabel: "ARate", defenseKey: "aRateD", defenseLabel: "ARateD" },
  { offenseKey: "toPct", offenseLabel: "TO%", defenseKey: "toPctD", defenseLabel: "TO%D" },
  { offenseKey: "orPct", offenseLabel: "OR%", defenseKey: "drPct", defenseLabel: "DR%" },
];

type RadarCompareDatum = {
  axis: string;
  teamAScore: number;
  teamBScore: number;
  teamARaw: number | null;
  teamBRaw: number | null;
  teamAStatLabel: string;
  teamBStatLabel: string;
  teamAKey: RadarMetricKey;
  teamBKey: RadarMetricKey;
};

function formatRaw(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatNormalized(value: number) {
  return `${Math.round(value)}%`;
}

export function DirectCompareRadar({ teams, teamA, teamB }: DirectCompareRadarProps) {
  const phone = useMobileLayout();
  const [mode, setMode] = useState<CompareMode>("like-for-like");
  const [family, setFamily] = useState<string>("shooting");
  const [attackingSide, setAttackingSide] = useState<"a" | "b">("a");
  const radarBounds = useMemo(() => createRadarBounds(teams), [teams]);
  const teamAColor = teamColorInk(teamA.teamColor);
  const teamBColor = teamColorInk(teamB.teamColor);

  const metricMetaByKey = useMemo(() => {
    const map = new Map<RadarMetricKey, RadarMetricMeta>();

    for (const group of radarMetricGroups) {
      for (const metric of group.metrics) {
        map.set(metric.key, { label: metric.label, higherIsBetter: metric.higherIsBetter });
      }
    }

    return map;
  }, []);

  const likeForLikeData = useMemo<RadarCompareDatum[]>(() => {
    const flattenedMetrics: Array<{
      key: RadarMetricKey;
      label: string;
      higherIsBetter: boolean;
    }> = [];

    for (const group of radarMetricGroups) {
      for (const metric of group.metrics) {
        flattenedMetrics.push(metric);
      }
    }

    return flattenedMetrics.map((metric) => {
      const teamARaw = teamA.predictiveMetrics[metric.key];
      const teamBRaw = teamB.predictiveMetrics[metric.key];
      const teamANormalized =
        normalizeRadarToPercent(teamARaw, radarBounds[metric.key], metric.higherIsBetter) ?? 0;
      const teamBNormalized =
        normalizeRadarToPercent(teamBRaw, radarBounds[metric.key], metric.higherIsBetter) ?? 0;

      return {
        axis: metric.label,
        teamAScore: teamANormalized,
        teamBScore: teamBNormalized,
        teamARaw: typeof teamARaw === "number" ? teamARaw : null,
        teamBRaw: typeof teamBRaw === "number" ? teamBRaw : null,
        teamAStatLabel: metric.label,
        teamBStatLabel: metric.label,
        teamAKey: metric.key,
        teamBKey: metric.key,
      };
    });
  }, [teamA, teamB, radarBounds]);

  const counterpartData = useMemo<RadarCompareDatum[]>(() => {
    const forward = counterpartPairs.map((pair) => {
      const offenseMeta = metricMetaByKey.get(pair.offenseKey);
      const defenseMeta = metricMetaByKey.get(pair.defenseKey);
      const teamARaw = teamA.predictiveMetrics[pair.offenseKey];
      const teamBRaw = teamB.predictiveMetrics[pair.defenseKey];
      const teamANormalized =
        normalizeRadarToPercent(teamARaw, radarBounds[pair.offenseKey], offenseMeta?.higherIsBetter ?? true) ?? 0;
      const teamBNormalized =
        normalizeRadarToPercent(teamBRaw, radarBounds[pair.defenseKey], defenseMeta?.higherIsBetter ?? true) ?? 0;

      return {
        axis: `${pair.offenseLabel} vs ${pair.defenseLabel}`,
        teamAScore: teamANormalized,
        teamBScore: teamBNormalized,
        teamARaw: typeof teamARaw === "number" ? teamARaw : null,
        teamBRaw: typeof teamBRaw === "number" ? teamBRaw : null,
        teamAStatLabel: pair.offenseLabel,
        teamBStatLabel: pair.defenseLabel,
        teamAKey: pair.offenseKey,
        teamBKey: pair.defenseKey,
      };
    });

    const reverse = counterpartPairs.map((pair) => {
      const offenseMeta = metricMetaByKey.get(pair.offenseKey);
      const defenseMeta = metricMetaByKey.get(pair.defenseKey);
      const teamARaw = teamA.predictiveMetrics[pair.defenseKey];
      const teamBRaw = teamB.predictiveMetrics[pair.offenseKey];
      const teamANormalized =
        normalizeRadarToPercent(teamARaw, radarBounds[pair.defenseKey], defenseMeta?.higherIsBetter ?? true) ?? 0;
      const teamBNormalized =
        normalizeRadarToPercent(teamBRaw, radarBounds[pair.offenseKey], offenseMeta?.higherIsBetter ?? true) ?? 0;

      return {
        axis: `${pair.defenseLabel} vs ${pair.offenseLabel}`,
        teamAScore: teamANormalized,
        teamBScore: teamBNormalized,
        teamARaw: typeof teamARaw === "number" ? teamARaw : null,
        teamBRaw: typeof teamBRaw === "number" ? teamBRaw : null,
        teamAStatLabel: pair.defenseLabel,
        teamBStatLabel: pair.offenseLabel,
        teamAKey: pair.defenseKey,
        teamBKey: pair.offenseKey,
      };
    });

    return [...forward, ...reverse];
  }, [metricMetaByKey, radarBounds, teamA, teamB]);

  const chartData = mode === "counterpart" ? counterpartData : likeForLikeData;
  const counterpart = mode === "counterpart";
  const families = radarMetricGroups.filter(group => !counterpart || group.key !== "defense");
  const selectedFamily = families.find(group => group.key === family) ?? families[0];
  const familyKeys = new Set<RadarMetricKey>(selectedFamily.metrics.map(metric => metric.key));
  const mobileRows = counterpart
    ? counterpartData.filter((row, index) => {
        const attackingA = index < counterpartPairs.length;
        return attackingA === (attackingSide === "a") && familyKeys.has(attackingA ? row.teamAKey : row.teamBKey);
      })
    : likeForLikeData.filter(row => familyKeys.has(row.teamAKey));

  return (
    <section data-court-surface aria-label="Direct team radar comparison" className={`min-w-0 space-y-4 rounded-lg border bg-card p-3 sm:p-5 ${styles.direct}`}>
      <header className="space-y-3">
        <h2 className="text-xl font-semibold tracking-tight">{phone ? "Direct comparison" : "Team radar comparison"}</h2>
        <div className="space-y-2">
          <div role="group" aria-label="Radar chart mode" className="inline-flex max-w-full flex-wrap gap-1 rounded-md border p-1">
            <Button
              type="button"
              size="sm"
              variant={mode === "like-for-like" ? "default" : "ghost"}
              aria-pressed={mode === "like-for-like"}
              onClick={() => setMode("like-for-like")}
            >
              Like-for-like
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === "counterpart" ? "default" : "ghost"}
              aria-pressed={mode === "counterpart"}
              onClick={() => setMode("counterpart")}
            >
              Offense vs Opponent Defense
            </Button>
          </div>
          {!phone && <p className={`${styles.modeDescription} text-xs text-muted-foreground`}>
            <span aria-hidden={mode !== "like-for-like"}>Both teams are plotted against identical metric axes.</span>
            <span aria-hidden={mode !== "counterpart"}>
              Each axis matches {teamA.name}’s offense against {teamB.name}’s defense or the reverse.
            </span>
          </p>}
        </div>
      </header>

      {phone ? <div className="space-y-2">
        <div className={styles.directControls}>
          <select className={styles.familySelect} aria-label="Metric family" value={selectedFamily.key}
            onChange={event => setFamily(event.target.value)}>
            {families.map(group => <option key={group.key} value={group.key}>{group.label}</option>)}
          </select>
          {counterpart && <select className={styles.familySelect} aria-label="Team on offense" value={attackingSide}
            onChange={event => setAttackingSide(event.target.value === "a" ? "a" : "b")}>
            <option value="a">{teamA.name} offense</option>
            <option value="b">{teamB.name} offense</option>
          </select>}
        </div>
        <table className={styles.directTable} aria-label={`${selectedFamily.label} comparison`}>
          <thead><tr><th scope="col">Metric</th>
            <th scope="col">{teamA.name}{counterpart && <small className="block">{attackingSide === "a" ? "Offense" : "Defense"}</small>}</th>
            <th scope="col">{teamB.name}{counterpart && <small className="block">{attackingSide === "b" ? "Offense" : "Defense"}</small>}</th>
          </tr></thead>
          <tbody>{mobileRows.map(row => <tr key={row.axis}>
            <th scope="row">{counterpart ? row.axis.replace(" vs ", " / ") : row.axis}</th>
            {([[row.teamARaw, row.teamAScore, teamAColor], [row.teamBRaw, row.teamBScore, teamBColor]] as const)
              .map(([raw, score, color], index) => <td key={index}>
                {formatRaw(raw)}
                {raw != null && <span className={styles.valueBar} role="img" aria-label={`League scale: ${Math.round(score)} of 100`}>
                  <i style={{ width: `${score}%`, backgroundColor: color }} />
                </span>}
              </td>)}
          </tr>)}</tbody>
        </table>
      </div> : <div className="space-y-4 rounded-md border p-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-2 rounded-md border px-2 py-1">
            <span className="w-6 border-t-[3px]" style={{ borderColor: teamAColor }} aria-hidden="true" />
            <span className="font-medium">{teamA.name}</span>
          </span>
          <span className="inline-flex items-center gap-2 rounded-md border px-2 py-1">
            <span className="w-6 border-t-[3px] border-dashed" style={{ borderColor: teamBColor }} aria-hidden="true" />
            <span className="font-medium">{teamB.name}</span>
          </span>
        </div>

        <div className={`h-[clamp(20rem,62vh,40rem)] w-full min-w-0 ${styles.radar}`}>
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={chartData} outerRadius="70%" margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
              <PolarGrid stroke="var(--border)" />
              <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, width: 54, fill: "var(--muted-foreground)" }} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
              <Tooltip
                cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) {
                    return null;
                  }

                  const datum = payload[0]?.payload as RadarCompareDatum | undefined;
                  if (!datum) {
                    return null;
                  }

                  return (
                    <div className="space-y-1 rounded-md border bg-popover px-2 py-1.5 text-xs shadow-sm">
                      <p className="font-medium">{label}</p>
                      <p className="text-muted-foreground">
                        {teamA.name} {datum.teamAStatLabel}: {formatRaw(datum.teamARaw)} ({formatNormalized(datum.teamAScore)})
                      </p>
                      <p className="text-muted-foreground">
                        {teamB.name} {datum.teamBStatLabel}: {formatRaw(datum.teamBRaw)} ({formatNormalized(datum.teamBScore)})
                      </p>
                    </div>
                  );
                }}
              />
              <Radar
                name={teamA.name}
                dataKey="teamAScore"
                stroke={teamAColor}
                strokeWidth={2.5}
                fill={teamAColor}
                fillOpacity={0.18}
                dot={{ r: 2.5, fill: teamAColor, stroke: "var(--card)", strokeWidth: 1 }}
              />
              <Radar
                name={teamB.name}
                dataKey="teamBScore"
                stroke={teamBColor}
                strokeWidth={2.5}
                strokeDasharray="7 4"
                fill={teamBColor}
                fillOpacity={0.12}
                dot={{ r: 3, fill: "var(--card)", stroke: teamBColor, strokeWidth: 1.5 }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </div>}

      <p className="text-xs text-muted-foreground">
        {phone ? "Bars show each value on the season’s league scale. A full bar is the strongest value."
          : "A score of 100 marks the strongest value for each metric across the teams in this season."}
      </p>
    </section>
  );
}
