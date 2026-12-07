"use client";

import type { Team } from "@/lib/schema/team";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { normalizeTeamColor, teamColorInk } from "@/lib/team-color";
import { cn } from "@/lib/utils";
import { usesImportedRatings } from "@/lib/metrics/team-season";
import {
  createRatingBounds,
  createRadarBounds,
  formatTorvikMargin,
  metricWinnerClass,
  normalizeRadarToPercent,
  gaugeValues,
  radarMetricGroups,
  ratingScaleColor,
  ratingGaugeMetrics,
} from "@/lib/metrics/rating-normalization";
import {
  Label,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  RadialBar,
  RadialBarChart,
} from "recharts";

export type RatingsSection = "ratings" | (typeof radarMetricGroups)[number]["key"];

type RatingGaugesProps = {
  team: Team;
  teams: Team[];
  opponent?: Team | null;
  season?: number;
  className?: string;
  section?: RatingsSection;
};

function formatRatingValue(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }

  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function RatingGauges({ team, teams, opponent = null, season, className, section }: RatingGaugesProps) {
  const imported = usesImportedRatings(season);
  const ratings = gaugeValues(team, imported, teams);
  const opponentRatings = opponent ? gaugeValues(opponent, imported) : null;
  const bounds = createRatingBounds(teams, imported);
  const radarBounds = createRadarBounds(teams);
  const radarColor = teamColorInk(team.teamColor);
  const brandColor = normalizeTeamColor(team.teamColor) ?? radarColor;

  return (
    <div className={cn("w-full rounded-lg border bg-card p-3", className)}>
      {(!section || section === "ratings") && <>
        <p className="mb-2 text-sm font-semibold">{imported ? "Archived ratings" : "Ratings and pace"}</p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ratingGaugeMetrics.map((metric) => {
          const value = ratings[metric.key];
          const opponentValue = opponentRatings?.[metric.key];
          const higherIsBetter = imported || metric.key !== "defense";
          const pace = !imported && metric.key === "pace";
          const margin = !imported && metric.key === "net";
          const label = imported ? metric.archiveLabel : metric.label;
          const normalizedPercent = normalizeRadarToPercent(value, bounds[metric.key], higherIsBetter);
          const normalizedValue = normalizedPercent ?? 0;
          const percentLabel = normalizedPercent == null ? "--" : `${Math.round(normalizedPercent)}%`;
          const rank = ratings[metric.rankKey];
          const color = pace && normalizedPercent != null ? "var(--primary)" : ratingScaleColor(normalizedPercent);
          const chartData = [
            {
              name: label,
              value: normalizedValue,
              fill: color,
            },
          ];
          const chartConfig = {
            metric: {
              label,
              color,
            },
          } satisfies ChartConfig;

          return (
            <div key={metric.key} data-gauge-card="" className="rounded-md border p-2">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                <p className="font-medium text-muted-foreground" title={margin ? "Torvik adjusted offense minus adjusted defense, in points per 100 possessions" : undefined}>{label}</p>
                {rank ? (
                  <span className="rounded-sm border px-1 py-0.5 text-[10px] text-muted-foreground">
                    #{rank}
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <ChartContainer config={chartConfig} className="size-16">
                  <RadialBarChart
                    data={chartData}
                    width={64}
                    height={64}
                    cx={32}
                    cy={32}
                    startAngle={90}
                    endAngle={-270}
                    innerRadius={20}
                    outerRadius={30}
                  >
                    <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                    <PolarRadiusAxis tick={false} tickLine={false} axisLine={false} domain={[0, 100]}>
                      <Label
                        content={({ viewBox }) => {
                          if (!viewBox || !("cx" in viewBox) || !("cy" in viewBox)) {
                            return null;
                          }
                          return (
                            <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                              <tspan x={viewBox.cx} y={viewBox.cy} className="fill-foreground text-[10px] font-semibold">
                                {percentLabel}
                              </tspan>
                            </text>
                          );
                        }}
                      />
                    </PolarRadiusAxis>
                    <RadialBar
                      dataKey="value"
                      background={{ fill: "var(--muted)" }}
                      cornerRadius={6}
                    />
                  </RadialBarChart>
                </ChartContainer>

                <div className="min-w-0">
                  <p className={cn("text-sm font-semibold", !pace && metricWinnerClass(value, opponentValue, higherIsBetter))}>
                    {margin ? formatTorvikMargin(value) : formatRatingValue(value)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">{imported ? "raw rating" : pace ? "poss / 40 min" : "pts / 100 poss"}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      </>}
      {section !== "ratings" && <div className={section ? "grid" : "mt-3 grid gap-2.5 md:grid-cols-3"}>
        {radarMetricGroups.filter(group => !section || group.key === section).map((group) => {
          const radarData = group.metrics.map((metric) => {
            const rawValue = team.predictiveMetrics[metric.key];
            const normalized = normalizeRadarToPercent(
              rawValue,
              radarBounds[metric.key],
              metric.higherIsBetter,
            );
            return {
              stat: metric.label,
              score: normalized ?? 0,
              rawValue,
            };
          });

          const radarConfig = {
            radar: {
              label: group.label,
              color: radarColor,
            },
          } satisfies ChartConfig;

          return (
            <div key={group.key} className="rounded-md border p-2">
              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">{group.label}</p>
              <ChartContainer config={radarConfig} className="h-[var(--team-radar-height,11rem)] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="72%">
                    <PolarGrid stroke="var(--border)" />
                    <PolarAngleAxis dataKey="stat" tick={{ fontSize: 10, fill: "var(--muted-foreground)" }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Tooltip
                      cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) {
                          return null;
                        }

                        const point = payload[0]?.payload as
                          | { rawValue: number | null; score: number }
                          | undefined;
                        const rawValue =
                          point?.rawValue == null || Number.isNaN(point.rawValue)
                            ? "-"
                            : Number.isInteger(point.rawValue)
                              ? String(point.rawValue)
                              : point.rawValue.toFixed(1);
                        const normalized = point?.score == null ? "-" : `${Math.round(point.score)}%`;

                        return (
                          <div className="rounded-md border bg-popover px-2 py-1.5 text-xs shadow-sm">
                            <p className="font-medium">{label}</p>
                            <p className="text-muted-foreground">Raw: {rawValue}</p>
                            <p className="text-muted-foreground">Normalized: {normalized}</p>
                          </div>
                        );
                      }}
                    />
                    <Radar
                      dataKey="score"
                      stroke={radarColor}
                      strokeWidth={2}
                      fill={`color-mix(in srgb, ${brandColor} 50%, ${radarColor})`}
                      fillOpacity={0.45}
                      dot={{
                        r: 3,
                        fill: brandColor,
                        stroke: radarColor,
                        strokeWidth: 1.5,
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </ChartContainer>
            </div>
          );
        })}
      </div>}
    </div>
  );
}
