"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, TrendingDown, TrendingUp, XIcon } from "lucide-react";
import { TeamNotes } from "@/components/teams/team-notes";
import { TeamNameWithLogo } from "@/components/teams/team-name-with-logo";
import { RatingGauges } from "@/components/teams/rating-gauges";
import { CommitteeComparison, CommitteeMetrics } from "@/components/teams/committee-metrics";
import { CommitteeSourceNote, MetricsViewSwitch, useMetricsView } from "@/components/teams/metrics-view-switch";
import { useMobileLayout } from "@/components/ui/use-mobile-layout";
import { LineupWorkspace } from "@/components/teams/lineup-workspace";
import { DirectCompareRadar } from "@/components/compare/direct-compare-radar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import tabStyles from "@/components/ui/court-tabs.module.css";
import styles from "./compare-desktop.module.css";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatRank, formatRankedRating, formatRecord } from "@/lib/format";
import { getTeamLogoPath, getTeamLogoPlaceholderPath } from "@/lib/team-logo";
import type { Game } from "@/lib/schema/game";
import type { BracketState } from "@/lib/schema/bracket";
import { teamColorFill, teamColorInk } from "@/lib/team-color";
import { teamTagBadgeClass } from "@/lib/tags";
import type { TeamNote } from "@/lib/schema/note";
import { prependTeamNote } from "@/lib/notes/by-season";
import { cn } from "@/lib/utils";
import { type Team } from "@/lib/schema/team";
import { currentBasketballSeason, formatWab, usesImportedRatings } from "@/lib/metrics/team-season";
import {
  buildTeamTravelProjection,
  collectMissingBracketLocationLabels,
  type TeamTravelProjection,
} from "@/lib/travel/team-travel";

function winnerClass(a: number | null | undefined, b: number | null | undefined, lowerIsBetter: boolean) {
  if (a == null || b == null || a === b) {
    return "";
  }

  const aWins = lowerIsBetter ? a < b : a > b;
  return aWins ? "font-semibold text-emerald-800" : "";
}

function formatQuadRecord(wins: number | undefined, losses: number | undefined) {
  if (wins === undefined || losses === undefined) {
    return "-";
  }

  return `${wins}-${losses}`;
}

type PickerSlot = "left" | "right";

const sheetSections = [
  { id: "ratings", label: "Ratings and pace" },
  { id: "shooting", label: "Shooting" },
  { id: "defense", label: "Defense" },
  { id: "possession", label: "Possession" },
  { id: "rankings", label: "Rankings and résumé" },
  { id: "quads", label: "Quad records" },
  { id: "notes", label: "Notes" },
] as const;

type CompareViewProps = {
  teams: Team[];
  initialTeamAId?: string;
  initialTeamBId?: string;
  initialLineupView?: boolean;
  initialOpponentPicker?: boolean;
  bracketGameId?: string;
  season?: number;
  bracketState?: BracketState;
};

type CompareMetric = {
  label: string;
  lowerIsBetter: boolean;
  value: (team: Team) => number | null | undefined;
  format?: (value: number) => string;
};
const netRank: CompareMetric = { label: "NET", lowerIsBetter: true, value: t => t.predictiveMetrics.netRanking };
const torvikRank: CompareMetric = { label: "T-Rank", lowerIsBetter: true, value: t => t.predictiveMetrics.bartTorvikRank };
const currentRankings: CompareMetric[] = [
  netRank,
  { label: "CBBD rank", lowerIsBetter: true, value: t => t.cbbdRatings?.rank },
  torvikRank,
];
const archivedRankings: CompareMetric[] = [
  netRank,
  { label: "KenPom", lowerIsBetter: true, value: t => t.predictiveMetrics.kenpomAdjEm },
  { label: "EvanMiya", lowerIsBetter: true, value: t => t.predictiveMetrics.evanMiyaRank },
  torvikRank,
];
const wabRank: CompareMetric = { label: "WAB rank", lowerIsBetter: true, value: t => t.resumeMetrics.wab };
const currentResume: CompareMetric[] = [
  wabRank,
  { label: "WAB", lowerIsBetter: false, value: t => t.ncaaSheet?.wab, format: formatWab },
];
const archivedResume: CompareMetric[] = [
  wabRank,
  { label: "KPI", lowerIsBetter: true, value: t => t.resumeMetrics.kpi },
];
const currentEfficiencies: CompareMetric[] = [
  { label: "Torvik ADJOE", lowerIsBetter: false, value: t => t.torvik?.adjoe },
  { label: "Torvik ADJDE", lowerIsBetter: true, value: t => t.torvik?.adjde },
];
const archivedEfficiencies: CompareMetric[] = [
  { label: "Adj Offense", lowerIsBetter: true, value: t => t.predictiveMetrics.offenseAdj },
  { label: "Adj Defense", lowerIsBetter: true, value: t => t.predictiveMetrics.defenseAdj },
];

function formatDecimal(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  if (Number.isInteger(value)) {
    return String(value);
  }

  return value.toFixed(1);
}

function normalizeWinProbPercent(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return null;
  }

  const normalized = value > 1 ? value : value * 100;
  return Math.min(100, Math.max(0, normalized));
}

function signedNumber(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

function formatSpreadValue(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  if (value === 0) {
    return "PK";
  }

  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

function favoriteTeamFromLine(line: number | null, homeTeam: string, awayTeam: string) {
  if (line === null || Number.isNaN(line) || line === 0) {
    return null;
  }

  return line < 0 ? homeTeam : awayTeam;
}

function resolveWinProbSplit(homeValue: number | null, awayValue: number | null) {
  const home = normalizeWinProbPercent(homeValue);
  const away = normalizeWinProbPercent(awayValue);

  if (home === null && away === null) {
    return null;
  }

  if (home !== null && away === null) {
    return { home, away: Math.max(0, 100 - home) };
  }

  if (home === null && away !== null) {
    return { home: Math.max(0, 100 - away), away };
  }

  const safeHome = home ?? 50;
  const safeAway = away ?? 50;
  const total = safeHome + safeAway;
  if (total <= 0) {
    return { home: 50, away: 50 };
  }

  return {
    home: (safeHome / total) * 100,
    away: (safeAway / total) * 100,
  };
}

function teamForGameSide(teamName: string, teams: Team[]) {
  const target = teamName.trim().toLowerCase();
  const matched = teams.find((team) => team.name.trim().toLowerCase() === target);
  if (!matched) {
    return null;
  }

  return {
    team: matched,
    color: teamColorInk(matched.teamColor),
  };
}

function milesText(value: number | null) {
  if (value === null) {
    return "-";
  }
  return `${value.toLocaleString()} mi`;
}

function readableRoundLabel(round: string | null) {
  if (!round) {
    return null;
  }
  return round
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function travelStopHoverText(projection: TeamTravelProjection, stopIndexes: number[]) {
  return stopIndexes
    .map((stopIndex) => {
      const stop = projection.stops[stopIndex];
      if (!stop) {
        return null;
      }
      if (stop.kind === "origin") {
        return `${stopIndex + 1}. Home: ${stop.label}`;
      }
      const roundLabel = readableRoundLabel(stop.round);
      const opponentText = stop.opponentLabel ? ` vs ${stop.opponentLabel}` : "";
      return `${stopIndex + 1}. ${roundLabel ?? "Game"}: ${stop.label}${opponentText}`;
    })
    .filter((entry): entry is string => Boolean(entry))
    .join(" | ");
}

type TravelTimelinePoint = {
  id: string;
  stopIndexes: number[];
  positionPercent: number;
  includesHighlightedGame: boolean;
};

type TravelTimelineSegment = {
  id: string;
  miles: number | null;
  widthPercent: number;
  centerPercent: number;
  includesHighlightedGame: boolean;
};

function travelMilesThroughGame(projection: TeamTravelProjection, gameId?: string) {
  const targetStopIndex = gameId
    ? projection.stops.findIndex((stop) => stop.gameId === gameId)
    : projection.stops.length - 1;
  if (targetStopIndex <= 0) {
    return {
      knownMiles: 0,
      miles: 0 as number | null,
    };
  }

  let knownMiles = 0;
  let hasUnknown = false;
  for (let legIndex = 0; legIndex < targetStopIndex; legIndex += 1) {
    const miles = projection.legs[legIndex]?.miles ?? null;
    if (miles === null) {
      hasUnknown = true;
      continue;
    }
    knownMiles += miles;
  }

  return {
    knownMiles: Math.round(knownMiles),
    miles: hasUnknown ? null : Math.round(knownMiles),
  };
}

function buildTravelTimeline(projection: TeamTravelProjection, highlightedGameId?: string) {
  if (projection.stops.length === 0) {
    return { points: [] as TravelTimelinePoint[], segments: [] as TravelTimelineSegment[] };
  }

  function coordKeyForStopIndex(stopIndex: number) {
    const stop = projection.stops[stopIndex];
    if (!stop?.coord) {
      return null;
    }
    return `${stop.coord.lat.toFixed(5)},${stop.coord.lng.toFixed(5)}`;
  }

  const collapsedPoints: Array<{ id: string; stopIndexes: number[] }> = [
    { id: projection.stops[0].id, stopIndexes: [0] },
  ];
  const collapsedSegments: Array<{ id: string; miles: number | null }> = [];

  for (let stopIndex = 1; stopIndex < projection.stops.length; stopIndex += 1) {
    const previousStopIndex = stopIndex - 1;
    const sameAsPreviousLocation =
      coordKeyForStopIndex(previousStopIndex) !== null &&
      coordKeyForStopIndex(previousStopIndex) === coordKeyForStopIndex(stopIndex);

    if (sameAsPreviousLocation) {
      collapsedPoints[collapsedPoints.length - 1].stopIndexes.push(stopIndex);
      continue;
    }

    collapsedPoints.push({ id: projection.stops[stopIndex].id, stopIndexes: [stopIndex] });
    const leg = projection.legs[previousStopIndex] ?? null;
    collapsedSegments.push({
      id: `${projection.stops[previousStopIndex].id}-${projection.stops[stopIndex].id}`,
      miles: leg?.miles ?? null,
    });
  }

  const knownMiles = collapsedSegments
    .map((segment) => segment.miles)
    .filter((miles): miles is number => miles !== null && miles > 0);
  const knownTotal = knownMiles.reduce((sum, miles) => sum + miles, 0);
  const fallbackMiles = knownMiles.length > 0 ? knownTotal / knownMiles.length : 1;
  const weightedSegments = collapsedSegments.map((segment) => ({
    ...segment,
    widthWeight: segment.miles !== null && segment.miles > 0 ? segment.miles : fallbackMiles,
  }));
  const totalWeight = weightedSegments.reduce((sum, segment) => sum + segment.widthWeight, 0);

  let cumulativeWeight = 0;
  const points = collapsedPoints.map((point, pointIndex) => {
    const positionPercent =
      pointIndex === 0 || totalWeight <= 0 ? 0 : Math.min(100, (cumulativeWeight / totalWeight) * 100);
    if (pointIndex < weightedSegments.length) {
      cumulativeWeight += weightedSegments[pointIndex].widthWeight;
    }
    const includesHighlightedGame = Boolean(
      highlightedGameId &&
        point.stopIndexes.some((stopIndex) => projection.stops[stopIndex]?.gameId === highlightedGameId),
    );
    return {
      ...point,
      positionPercent,
      includesHighlightedGame,
    };
  });

  let cumulativePercent = 0;
  const segments = weightedSegments.map((segment, index) => {
    const widthPercent = totalWeight > 0 ? (segment.widthWeight / totalWeight) * 100 : 0;
    const startPercent = cumulativePercent;
    cumulativePercent += widthPercent;
    const includesHighlightedGame = points[index + 1]?.includesHighlightedGame ?? false;
    return {
      id: segment.id,
      miles: segment.miles !== null ? Math.round(segment.miles) : null,
      widthPercent,
      centerPercent: startPercent + widthPercent / 2,
      includesHighlightedGame,
    };
  });

  return { points, segments };
}

type CompareTravelLineProps = {
  teamTravelHref: string;
  teamName: string;
  projection: TeamTravelProjection;
  highlightedGameId?: string;
  accentColor: string;
};

function CompareTravelLine({ teamName, teamTravelHref, projection, highlightedGameId, accentColor }: CompareTravelLineProps) {
  const timeline = useMemo(
    () => buildTravelTimeline(projection, highlightedGameId),
    [highlightedGameId, projection],
  );
  const milesThroughHighlighted = useMemo(
    () => travelMilesThroughGame(projection, highlightedGameId),
    [highlightedGameId, projection],
  );
  const lineMiles =
    highlightedGameId !== undefined
      ? milesThroughHighlighted.miles ?? milesThroughHighlighted.knownMiles
      : projection.totalMiles ?? projection.knownMilesTotal;

  return (
    <div className="rounded-md border p-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <Link className="text-xs text-muted-foreground underline underline-offset-2" href={teamTravelHref}>{teamName} travel path</Link>
        <p className="text-xs font-semibold">{milesText(lineMiles)}</p>
      </div>
      <div className="relative h-9">
        <div className="absolute inset-x-0 top-0 h-4">
          {timeline.segments.map((segment) =>
            segment.widthPercent >= 9 ? (
              <span
                key={`compare-distance-${teamName}-${segment.id}`}
                className={cn(
                  "absolute -translate-x-1/2 whitespace-nowrap text-[10px] font-medium",
                  segment.includesHighlightedGame ? "text-emerald-800" : "text-muted-foreground",
                )}
                style={{ left: `${segment.centerPercent}%` }}
              >
                {milesText(segment.miles)}
              </span>
            ) : null,
          )}
        </div>
        <div className="absolute left-0 right-0 top-5 flex h-2 -translate-y-1/2 overflow-hidden rounded-full border bg-muted/30">
          {timeline.segments.length === 0 ? (
            <div className="h-2 w-full bg-muted" />
          ) : (
            timeline.segments.map((segment) => (
              <div
                key={`compare-segment-${teamName}-${segment.id}`}
                className={cn(
                  "h-2 border-r border-background/60",
                  !segment.includesHighlightedGame && "bg-muted-foreground/50",
                  segment.includesHighlightedGame && "h-3 -mt-0.5 bg-emerald-700",
                )}
                style={{ width: `${segment.widthPercent}%` }}
              />
            ))
          )}
        </div>
        {timeline.points.map((point) => (
          <span
            key={`compare-dot-${teamName}-${point.id}-${point.stopIndexes[0]}`}
            className={cn(
              "absolute top-5 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background",
              point.includesHighlightedGame && "h-4 w-4 shadow-[0_0_10px_rgba(16,185,129,0.8)]",
            )}
            style={{ left: `${point.positionPercent}%`, backgroundColor: accentColor }}
            title={travelStopHoverText(projection, point.stopIndexes)}
          />
        ))}
      </div>
    </div>
  );
}

type BettingPanelProps = {
  game: Game;
  teams: Team[];
  loading: boolean;
  error: string | null;
};

function BettingPanel({ game, teams, loading, error }: BettingPanelProps) {
  const [activeWinSlice, setActiveWinSlice] = useState<"home" | "away" | null>(null);
  const awayPatternId = useId();
  const loadingText = loading ? "Loading betting lines..." : null;
  const errorText = !loading && error ? error : null;
  const home = teamForGameSide(game.home, teams);
  const away = teamForGameSide(game.away, teams);
  const homeColor = home?.color ?? "#245AA2";
  const awayColor = away?.color ?? "#A43B37";
  const winProbSplit = resolveWinProbSplit(game.homeWinProb, game.awayWinProb);
  const homeWinProb = winProbSplit?.home ?? 50;
  const awayWinProb = winProbSplit?.away ?? 50;
  const leadingSide = (() => {
    if (!winProbSplit) {
      return null;
    }
    if (homeWinProb >= awayWinProb) {
      return "home";
    }
    return "away";
  })();
  const leadingTeamName = leadingSide === "away" ? game.away : game.home;
  const spreadDifference =
    game.line === null || game.vegasLine === null || Number.isNaN(game.line) || Number.isNaN(game.vegasLine)
      ? null
      : game.line - game.vegasLine;
  const spreadAbsDifference = Math.abs(spreadDifference ?? 0);
  const spreadHasEdge = spreadDifference !== null && spreadAbsDifference >= 0.5;
  const spreadEdgeDirection =
    spreadDifference === null ? "neutral" : spreadDifference > 0 ? "over" : spreadDifference < 0 ? "under" : "neutral";
  const spreadBarWidth = Math.min((spreadAbsDifference || 0) * 6, 50);
  const spreadBarLeft = spreadEdgeDirection === "under" ? 50 - spreadBarWidth : 50;
  const spreadDirectionArrowCount =
    spreadEdgeDirection === "neutral" ? 0 : spreadBarWidth >= 26 ? 3 : spreadBarWidth >= 14 ? 2 : spreadBarWidth >= 7 ? 1 : 0;
  const spreadFavoriteTeam =
    favoriteTeamFromLine(game.vegasLine, game.home, game.away) ??
    favoriteTeamFromLine(game.line, game.home, game.away);
  const spreadUnderdogTeam =
    spreadFavoriteTeam === null ? null : spreadFavoriteTeam === game.home ? game.away : game.home;
  const spreadLeanTeam =
    spreadDifference === null || spreadDifference === 0
      ? null
      : spreadDifference < 0
        ? spreadFavoriteTeam
        : spreadUnderdogTeam;
  const spreadLeanColor =
    spreadLeanTeam === game.home ? homeColor : spreadLeanTeam === game.away ? awayColor : null;
  const spreadBarColor =
    spreadEdgeDirection === "neutral"
      ? "var(--muted-foreground)"
      : spreadLeanColor ?? (spreadEdgeDirection === "under" ? "#10B981" : "#F43F5E");
  const spreadDiffBadgeStyle =
    spreadHasEdge && spreadLeanColor
      ? {
          color: spreadLeanColor,
          borderColor: `${spreadLeanColor}66`,
          backgroundColor: `${spreadLeanColor}1A`,
        }
      : undefined;

  const totalDifference =
    game.ou === null || game.vegasOu === null || Number.isNaN(game.ou) || Number.isNaN(game.vegasOu)
      ? null
      : game.ou - game.vegasOu;
  const totalAbsDifference = Math.abs(totalDifference ?? 0);
  const totalHasEdge = totalDifference !== null && totalAbsDifference >= 1;
  const totalEdgeDirection =
    totalDifference === null ? "neutral" : totalDifference > 0 ? "over" : totalDifference < 0 ? "under" : "neutral";
  const totalIndicator = totalDifference === null ? 50 : 50 + Math.max(-45, Math.min(45, totalDifference * 2));
  const totalBarWidth = Math.min(totalAbsDifference * 2, 45);
  const totalBarLeft = totalEdgeDirection === "under" ? 50 - totalBarWidth : 50;
  const totalPercentDiff =
    totalDifference === null || game.vegasOu === null || game.vegasOu === 0
      ? null
      : ((totalDifference / game.vegasOu) * 100).toFixed(1);
  const donutSize = 224;
  const donutStroke = 32;
  const donutRadius = (donutSize - donutStroke) / 2;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const homeArcLength = (homeWinProb / 100) * donutCircumference;
  const awayArcLength = donutCircumference - homeArcLength;
  const hoveredTeamLabel =
    activeWinSlice === "home"
      ? `${game.home}: ${homeWinProb.toFixed(1)}%`
      : activeWinSlice === "away"
        ? `${game.away}: ${awayWinProb.toFixed(1)}%`
        : null;

  return (
    <section className="space-y-2 rounded-lg border bg-card p-4">
      <div>
        <h4 className="text-base font-semibold">Betting Context</h4>
        <p className="text-sm text-muted-foreground">Model projection vs market line for this bracket game.</p>
      </div>
      {loadingText ? <p className="text-sm text-muted-foreground">{loadingText}</p> : null}
      {errorText ? <p className="text-sm text-destructive">{errorText}</p> : null}
      {!loading && !error ? (
        <div className="grid gap-4 lg:grid-cols-4">
          <div className="flex h-full flex-col rounded-md border p-4 lg:col-span-1">
            <p className="text-xs text-muted-foreground">Win Probability</p>
            <div className="mt-3 flex flex-1 flex-col items-center justify-between gap-3">
              <div className="relative h-56 w-56">
                <svg width={donutSize} height={donutSize} viewBox={`0 0 ${donutSize} ${donutSize}`} className="-rotate-90">
                  <defs>
                    <pattern id={awayPatternId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                      <rect width="8" height="8" fill={awayColor} />
                      <rect width="2" height="8" fill="var(--card)" opacity={0.65} />
                    </pattern>
                  </defs>
                  <circle
                    cx={donutSize / 2}
                    cy={donutSize / 2}
                    r={donutRadius}
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth={donutStroke}
                  />
                  <circle
                    cx={donutSize / 2}
                    cy={donutSize / 2}
                    r={donutRadius}
                    fill="none"
                    stroke={homeColor}
                    strokeWidth={activeWinSlice === "home" ? donutStroke + 8 : donutStroke}
                    strokeDasharray={`${homeArcLength} ${donutCircumference - homeArcLength}`}
                    style={{
                      pointerEvents: "stroke",
                      cursor: "pointer",
                      filter: activeWinSlice === "home" ? "drop-shadow(0 4px 12px rgba(0,0,0,0.35))" : undefined,
                      transition: "all 0.2s ease-out",
                    }}
                    onMouseEnter={() => setActiveWinSlice("home")}
                    onMouseLeave={() => setActiveWinSlice(null)}
                  >
                    <title>{`${game.home}: ${homeWinProb.toFixed(1)}%`}</title>
                  </circle>
                  <circle
                    cx={donutSize / 2}
                    cy={donutSize / 2}
                    r={donutRadius}
                    fill="none"
                    stroke={`url(#${awayPatternId})`}
                    strokeWidth={activeWinSlice === "away" ? donutStroke + 8 : donutStroke}
                    strokeDasharray={`${awayArcLength} ${donutCircumference - awayArcLength}`}
                    strokeDashoffset={-homeArcLength}
                    style={{
                      pointerEvents: "stroke",
                      cursor: "pointer",
                      filter: activeWinSlice === "away" ? "drop-shadow(0 4px 12px rgba(0,0,0,0.35))" : undefined,
                      transition: "all 0.2s ease-out",
                    }}
                    onMouseEnter={() => setActiveWinSlice("away")}
                    onMouseLeave={() => setActiveWinSlice(null)}
                  >
                    <title>{`${game.away}: ${awayWinProb.toFixed(1)}%`}</title>
                  </circle>
                </svg>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <img
                    src={getTeamLogoPath(leadingTeamName)}
                    alt={`${leadingTeamName} logo`}
                    width={88}
                    height={88}
                    className="object-contain"
                    loading="lazy"
                    onError={(event) => {
                      const image = event.currentTarget;
                      image.onerror = null;
                      image.src = getTeamLogoPlaceholderPath();
                    }}
                  />
                </div>
              </div>
              <div className="min-h-5 text-center text-xs font-semibold">
                {hoveredTeamLabel ? <span>{hoveredTeamLabel}</span> : null}
              </div>
              <div className="grid w-full grid-cols-2 gap-2 text-[11px] font-medium">
                <span className="flex items-center gap-2 rounded border px-2 py-1 text-foreground">
                  <span
                    className="size-3 shrink-0 rounded-full"
                    style={{ background: `repeating-linear-gradient(45deg, ${awayColor} 0 3px, var(--card) 3px 4px)` }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 truncate">
                    {game.away}: {awayWinProb.toFixed(1)}%
                  </span>
                </span>
                <span className="flex items-center gap-2 rounded border px-2 py-1 text-foreground">
                  <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ backgroundColor: homeColor }} aria-hidden="true" />
                  <span className="min-w-0 truncate">
                    {game.home}: {homeWinProb.toFixed(1)}%
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-2">
            <div className="rounded-md border p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Spread</span>
                <Badge
                  variant={spreadLeanColor ? "outline" : "secondary"}
                  className="text-[10px] uppercase tracking-wide"
                  style={
                    spreadLeanColor
                      ? {
                          color: spreadLeanColor,
                          borderColor: `${spreadLeanColor}66`,
                          backgroundColor: `${spreadLeanColor}1A`,
                        }
                      : undefined
                  }
                >
                  {spreadLeanTeam ? `Model Lean: ${spreadLeanTeam}` : "Model Lean: None"}
                </Badge>
              </div>

              <div className="flex items-end justify-between gap-4">
                <div className="flex flex-col">
                  <span className="mb-1 text-xs text-muted-foreground">Vegas</span>
                  <span className="font-mono text-2xl font-semibold text-foreground">
                    {formatSpreadValue(game.vegasLine)}
                  </span>
                </div>

                <div className="flex flex-col items-center">
                  <div
                    className={cn(
                      "flex items-center gap-1 rounded-full border px-3 py-1",
                      spreadHasEdge && spreadLeanColor && "bg-background/50",
                      (!spreadHasEdge || !spreadLeanColor || spreadDifference === null) && "border-transparent bg-muted text-muted-foreground",
                    )}
                    style={spreadDiffBadgeStyle}
                  >
                    {spreadEdgeDirection === "under" && <ChevronLeft className="h-3.5 w-3.5" />}
                    {spreadEdgeDirection === "over" && <ChevronRight className="h-3.5 w-3.5" />}
                    {spreadEdgeDirection === "neutral" && <Minus className="h-3.5 w-3.5" />}
                    <span className="font-mono text-sm font-medium">{spreadDifference === null ? "-" : spreadAbsDifference.toFixed(1)}</span>
                  </div>
                  <span className="mt-1 text-xs text-muted-foreground">Diff</span>
                </div>

                <div className="flex flex-col items-end">
                  <span className="mb-1 text-xs text-muted-foreground">Model</span>
                  <span
                    className={cn(
                      "font-mono text-2xl font-semibold",
                      spreadHasEdge && spreadEdgeDirection === "under" && "text-emerald-700",
                      spreadHasEdge && spreadEdgeDirection === "over" && "text-rose-700",
                      (!spreadHasEdge || spreadDifference === null) && "text-foreground",
                    )}
                  >
                    {formatSpreadValue(game.line)}
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-muted">
                  <div className="absolute left-1/2 top-0 h-full w-0.5 bg-border" aria-hidden="true" />
                  <div
                    className={cn(
                      "absolute top-0 flex h-full items-center overflow-hidden rounded-full transition-all duration-300",
                    )}
                    style={{
                      left: `${spreadBarLeft}%`,
                      width: `${spreadBarWidth}%`,
                      backgroundColor: spreadBarColor,
                    }}
                  >
                    {spreadDirectionArrowCount > 0 ? (
                      <div
                        className={cn(
                          "flex w-full items-center px-1 text-white/90",
                          spreadEdgeDirection === "under" ? "justify-start" : "justify-end",
                        )}
                      >
                        {Array.from({ length: spreadDirectionArrowCount }).map((_, index) =>
                          spreadEdgeDirection === "under" ? (
                            <ChevronLeft key={`spread-dir-left-${index}`} className="h-2.5 w-2.5 drop-shadow-sm" aria-hidden="true" />
                          ) : (
                            <ChevronRight
                              key={`spread-dir-right-${index}`}
                              className="h-2.5 w-2.5 drop-shadow-sm"
                              aria-hidden="true"
                            />
                          ),
                        )}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <img
                    src={getTeamLogoPath(spreadFavoriteTeam ?? game.home)}
                    alt={`${spreadFavoriteTeam ?? game.home} logo`}
                    width={18}
                    height={18}
                    className="object-contain"
                    loading="lazy"
                    onError={(event) => {
                      const image = event.currentTarget;
                      image.onerror = null;
                      image.src = getTeamLogoPlaceholderPath();
                    }}
                  />
                  <img
                    src={getTeamLogoPath(spreadUnderdogTeam ?? game.away)}
                    alt={`${spreadUnderdogTeam ?? game.away} logo`}
                    width={18}
                    height={18}
                    className="object-contain"
                    loading="lazy"
                    onError={(event) => {
                      const image = event.currentTarget;
                      image.onerror = null;
                      image.src = getTeamLogoPlaceholderPath();
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-md border p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total</span>
                <div
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-2.5 py-1",
                    totalHasEdge && totalEdgeDirection === "over" && "bg-emerald-500/15",
                    totalHasEdge && totalEdgeDirection === "under" && "bg-rose-500/15",
                    (!totalHasEdge || totalDifference === null) && "bg-muted",
                  )}
                >
                  {totalEdgeDirection === "over" && (
                    <TrendingUp className={cn("h-3.5 w-3.5", totalHasEdge ? "text-emerald-700" : "text-muted-foreground")} />
                  )}
                  {totalEdgeDirection === "under" && (
                    <TrendingDown className={cn("h-3.5 w-3.5", totalHasEdge ? "text-red-700" : "text-muted-foreground")} />
                  )}
                  {totalEdgeDirection === "neutral" && <Minus className="h-3.5 w-3.5 text-muted-foreground" />}
                  <span
                    className={cn(
                      "text-xs font-semibold uppercase",
                      totalHasEdge && totalEdgeDirection === "over" && "text-emerald-700",
                      totalHasEdge && totalEdgeDirection === "under" && "text-red-700",
                      (!totalHasEdge || totalDifference === null) && "text-muted-foreground",
                    )}
                  >
                    {totalEdgeDirection === "over" ? "Over" : totalEdgeDirection === "under" ? "Under" : "Push"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-6">
                <div className="flex flex-col">
                  <span className="mb-1 text-xs text-muted-foreground">Vegas</span>
                  <span className="font-mono text-3xl font-semibold text-foreground">
                    {game.vegasOu === null || Number.isNaN(game.vegasOu) ? "-" : game.vegasOu.toFixed(1)}
                  </span>
                </div>

                <div className="flex flex-col items-center">
                  <div className="flex items-baseline gap-1">
                    <span
                      className={cn(
                        "font-mono text-xl font-bold",
                        totalHasEdge && totalEdgeDirection === "over" && "text-emerald-700",
                        totalHasEdge && totalEdgeDirection === "under" && "text-rose-700",
                        (!totalHasEdge || totalDifference === null) && "text-muted-foreground",
                      )}
                    >
                      {signedNumber(totalDifference)}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {totalPercentDiff === null ? "-" : `(${totalDifference && totalDifference > 0 ? "+" : ""}${totalPercentDiff}%)`}
                  </span>
                </div>

                <div className="flex flex-col items-end">
                  <span className="mb-1 text-xs text-muted-foreground">Model</span>
                  <span
                    className={cn(
                      "font-mono text-3xl font-semibold",
                      totalHasEdge && totalEdgeDirection === "over" && "text-emerald-700",
                      totalHasEdge && totalEdgeDirection === "under" && "text-rose-700",
                      (!totalHasEdge || totalDifference === null) && "text-foreground",
                    )}
                  >
                    {game.ou === null || Number.isNaN(game.ou) ? "-" : game.ou.toFixed(1)}
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-muted">
                  <div className="absolute left-1/2 top-0 z-10 h-full w-1 -translate-x-1/2 bg-orange-500/80" aria-hidden="true" />
                  <div
                    className={cn(
                      "absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full border-2 border-background transition-all duration-300",
                      totalHasEdge && totalEdgeDirection === "over" && "bg-emerald-500",
                      totalHasEdge && totalEdgeDirection === "under" && "bg-rose-500",
                      (!totalHasEdge || totalDifference === null) && "bg-muted-foreground",
                    )}
                    style={{ left: `${totalIndicator}%` }}
                  />
                  <div
                    className={cn(
                      "absolute top-0 h-full transition-all duration-300",
                      totalHasEdge && totalEdgeDirection === "over" && "bg-emerald-500/30",
                      totalHasEdge && totalEdgeDirection === "under" && "bg-rose-500/30",
                      (!totalHasEdge || totalDifference === null) && "bg-muted-foreground/30",
                    )}
                    style={{
                      left: `${totalBarLeft}%`,
                      width: `${totalBarWidth}%`,
                    }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
                  <span>Under</span>
                  <span>Over</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex h-full flex-col rounded-md border px-2 py-2 lg:col-span-1">
            <p className="text-xs text-muted-foreground">Predicted Score</p>
            <div className="mt-2 flex flex-1 items-center rounded-md border px-3 py-3">
              <div className="grid w-full grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)] items-center gap-2">
                <div className="min-w-0 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={getTeamLogoPath(game.home)}
                      alt={`${game.home} logo`}
                      width={52}
                      height={52}
                      className="shrink-0 object-contain"
                      loading="lazy"
                      onError={(event) => {
                        const image = event.currentTarget;
                        image.onerror = null;
                        image.src = getTeamLogoPlaceholderPath();
                      }}
                    />
                    <span className="w-full truncate text-sm font-semibold">{game.home}</span>
                  </div>
                  <p className="mt-3 text-5xl font-bold leading-none">{formatDecimal(game.homeScore)}</p>
                </div>

                <div className="text-center text-xl font-semibold text-muted-foreground">-</div>

                <div className="min-w-0 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <img
                      src={getTeamLogoPath(game.away)}
                      alt={`${game.away} logo`}
                      width={52}
                      height={52}
                      className="shrink-0 object-contain"
                      loading="lazy"
                      onError={(event) => {
                        const image = event.currentTarget;
                        image.onerror = null;
                        image.src = getTeamLogoPlaceholderPath();
                      }}
                    />
                    <span className="w-full truncate text-sm font-semibold">{game.away}</span>
                  </div>
                  <p className="mt-3 text-5xl font-bold leading-none">{formatDecimal(game.awayScore)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function CompareView({
  teams,
  initialTeamAId,
  initialTeamBId,
  initialLineupView = false,
  initialOpponentPicker = false,
  bracketGameId,
  season,
  bracketState,
}: CompareViewProps) {
  const validInitialTeamAId =
    initialTeamAId && teams.some((team) => team.id === initialTeamAId) ? initialTeamAId : null;
  const validInitialTeamBId =
    initialTeamBId && teams.some((team) => team.id === initialTeamBId) ? initialTeamBId : null;

  const [leftTeamId, setLeftTeamId] = useState<string | null>(() => {
    if (validInitialTeamAId) {
      return validInitialTeamAId;
    }

    if (validInitialTeamBId) {
      return validInitialTeamBId;
    }

    return null;
  });
  const [rightTeamId, setRightTeamId] = useState<string | null>(() => {
    if (!validInitialTeamAId || !validInitialTeamBId || validInitialTeamBId === validInitialTeamAId) {
      return null;
    }

    return validInitialTeamBId;
  });
  const phone = useMobileLayout();
  const startWithOpponentPicker = initialOpponentPicker && Boolean(leftTeamId && !rightTeamId);
  const [isPickerOpen, setIsPickerOpen] = useState(startWithOpponentPicker);
  const [view, setView] = useState(initialLineupView && leftTeamId && rightTeamId ? "lineups" : "side-by-side");
  const [pickerSlot, setPickerSlot] = useState<PickerSlot>(startWithOpponentPicker ? "right" : "left");
  const pickerTrigger = useRef<HTMLButtonElement | null>(null);
  const pickerButtons = useRef<Partial<Record<PickerSlot, HTMLButtonElement | null>>>({});
  const [pickerPanel, setPickerPanel] = useState<HTMLDivElement | null>(null);
  const [activeSlot, setActiveSlot] = useState<PickerSlot>("left");
  const [leftCommentTarget, setLeftCommentTarget] = useState<HTMLDivElement | null>(null);
  const [rightCommentTarget, setRightCommentTarget] = useState<HTMLDivElement | null>(null);
  const [sectionIndex, setSectionIndex] = useState(0);
  const previousSection = sheetSections[sectionIndex - 1];
  const nextSection = sheetSections[sectionIndex + 1];
  const sectionControl = useRef<HTMLDivElement | null>(null);
  const phoneSection = phone ? sheetSections[sectionIndex].id : undefined;
  const [searchQuery, setSearchQuery] = useState("");
  const [notesByTeamId, setNotesByTeamId] = useState<Record<string, TeamNote[]>>({});
  const [loadingNotesByTeamId, setLoadingNotesByTeamId] = useState<Record<string, boolean>>({});
  const [bettingGame, setBettingGame] = useState<Game | null>(null);
  const [bettingError, setBettingError] = useState<string | null>(null);
  const [isBettingLoading, setIsBettingLoading] = useState(false);
  const requestedNotesRef = useRef<Record<string, true>>({});

  const teamA = useMemo(
    () => teams.find((team) => team.id === leftTeamId) ?? null,
    [leftTeamId, teams],
  );
  const teamB = useMemo(
    () => teams.find((team) => team.id === rightTeamId) ?? null,
    [rightTeamId, teams],
  );
  const selectedPickerTeam = pickerSlot === "left" ? teamA : teamB;
  const activeTeam = (activeSlot === "right" && teamB) || teamA;
  const showTeamSwitch = phone && view === "side-by-side" && Boolean(teamA && teamB);

  // On iOS the keyboard changes the visual viewport before the layout viewport.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !pickerPanel) return;
    const fitPicker = () => {
      pickerPanel.style.setProperty("--picker-height", `${viewport.height}px`);
      pickerPanel.style.setProperty("--picker-top", `${viewport.offsetTop}px`);
    };
    fitPicker();
    viewport.addEventListener("resize", fitPicker);
    viewport.addEventListener("scroll", fitPicker);
    return () => {
      viewport.removeEventListener("resize", fitPicker);
      viewport.removeEventListener("scroll", fitPicker);
    };
  }, [pickerPanel]);
  const projectedTravelA = useMemo(() => {
    if (!bracketState || !teamA) {
      return null;
    }

    return buildTeamTravelProjection(bracketState, teamA.id, {
      label: teamA.homeCityState ?? null,
      lat: teamA.homeLat ?? null,
      lng: teamA.homeLng ?? null,
    });
  }, [bracketState, teamA]);
  const projectedTravelB = useMemo(() => {
    if (!bracketState || !teamB) {
      return null;
    }

    return buildTeamTravelProjection(bracketState, teamB.id, {
      label: teamB.homeCityState ?? null,
      lat: teamB.homeLat ?? null,
      lng: teamB.homeLng ?? null,
    });
  }, [bracketState, teamB]);
  const missingBracketLocations = useMemo(
    () => (bracketState ? collectMissingBracketLocationLabels(bracketState) : []),
    [bracketState],
  );

  const archived = usesImportedRatings(season);
  const [metricsView, setMetricsView] = useMetricsView();
  const hasCommitteeView = season === currentBasketballSeason() && teams.some(team => team.committee);
  const showCommittee = hasCommitteeView && metricsView === "committee";
  const showMetricsSwitch = view === "direct" || (view === "side-by-side" && (!phone || phoneSection === "rankings"));
  const predictiveCompareMetrics = archived ? archivedRankings : currentRankings;
  const resumeCompareMetrics = archived ? archivedResume : currentResume;
  const sideCompareMetrics = archived ? archivedEfficiencies : currentEfficiencies;

  const filteredTeams = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return teams.filter((team) => {
      const isTakenInOtherSlot =
        pickerSlot === "left" ? team.id === rightTeamId : team.id === leftTeamId;
      if (isTakenInOtherSlot) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      return (
        team.name.toLowerCase().includes(normalizedQuery) ||
        team.conference.toLowerCase().includes(normalizedQuery) ||
        team.tags.some((tag) => tag.label.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [leftTeamId, pickerSlot, rightTeamId, searchQuery, teams]);

  useEffect(() => {
    async function loadTeamNotes(teamId: string) {
      setLoadingNotesByTeamId((current) => ({ ...current, [teamId]: true }));

      try {
        const response = await fetch(`/api/notes?teamId=${encodeURIComponent(teamId)}`);
        if (!response.ok) {
          return;
        }

        const json = (await response.json()) as { notes?: TeamNote[] };
        setNotesByTeamId((current) => ({ ...current, [teamId]: json.notes ?? [] }));
      } finally {
        setLoadingNotesByTeamId((current) => ({ ...current, [teamId]: false }));
      }
    }

    const selectedTeamIds = [leftTeamId, rightTeamId].filter((teamId): teamId is string =>
      Boolean(teamId),
    );

    for (const teamId of selectedTeamIds) {
      if (requestedNotesRef.current[teamId]) {
        continue;
      }

      requestedNotesRef.current[teamId] = true;
      void loadTeamNotes(teamId);
    }
  }, [leftTeamId, rightTeamId]);

  useEffect(() => {
    if (!bracketGameId || !season) {
      setBettingGame(null);
      setBettingError(null);
      setIsBettingLoading(false);
      return;
    }

    const resolvedBracketGameId = bracketGameId;
    const resolvedSeason = season;
    let isCancelled = false;
    async function loadBettingGame() {
      setIsBettingLoading(true);
      setBettingError(null);

      try {
        const response = await fetch(
          `/api/games?bracketGameId=${encodeURIComponent(resolvedBracketGameId)}&season=${resolvedSeason}`,
        );
        if (!response.ok) {
          if (!isCancelled) {
            setBettingGame(null);
            setBettingError("Unable to load betting context.");
          }
          return;
        }

        const json = (await response.json()) as { game?: Game | null };
        if (!isCancelled) {
          setBettingGame(json.game ?? null);
          setBettingError(null);
        }
      } catch {
        if (!isCancelled) {
          setBettingGame(null);
          setBettingError("Unable to load betting context.");
        }
      } finally {
        if (!isCancelled) {
          setIsBettingLoading(false);
        }
      }
    }

    void loadBettingGame();

    return () => {
      isCancelled = true;
    };
  }, [bracketGameId, season]);

  function openPicker(slot: PickerSlot, trigger: HTMLButtonElement) {
    pickerTrigger.current = trigger;
    setPickerSlot(slot);
    setSearchQuery("");
    setIsPickerOpen(true);
  }

  function selectTeam(teamId: string) {
    setActiveSlot(pickerSlot);
    if (pickerSlot === "left") {
      setLeftTeamId(teamId);
    } else {
      setRightTeamId(teamId);
    }

    setSearchQuery("");
    setIsPickerOpen(false);
  }

  function removeTeam(slot: PickerSlot) {
    setIsPickerOpen(false);
    setActiveSlot("left");
    setView("side-by-side");
    if (slot === "left") {
      if (rightTeamId) {
        setLeftTeamId(rightTeamId);
        setRightTeamId(null);
        return;
      }

      setLeftTeamId(null);
      return;
    }

    setRightTeamId(null);
  }

  function metricClass(team: Team, opponent: Team | null, metric: CompareMetric) {
    return opponent ? winnerClass(metric.value(team), metric.value(opponent), metric.lowerIsBetter) : "";
  }

  function changeSection(index: number) {
    setSectionIndex(index);
    const control = sectionControl.current;
    if (control && control.getBoundingClientRect().top < 0) {
      control.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }

  function teamSheet(team: Team, opponent: Team | null) {
    const accentColor = teamColorInk(team.teamColor);
    const active = !phone || activeTeam?.id === team.id;
    const chartSection = phoneSection === "rankings" || phoneSection === "quads" || phoneSection === "notes"
      ? null : phoneSection;

    return (
      <section
        key={team.id}
        aria-label={`${team.name} team sheet`}
        hidden={!active}
        className={cn("h-full min-w-0 space-y-4 rounded-lg border border-t-4 bg-card p-4 shadow-sm", styles.sheet)}
        style={{ borderTopColor: accentColor }}
      >
        {phone && season === currentBasketballSeason() && <div className={styles.commentBar}
          ref={team.id === leftTeamId ? setLeftCommentTarget : setRightCommentTarget} />}
        {active && chartSection !== null && <div className={cn("space-y-3", styles.overview)}>
          {!phone && (
          <div className={cn("space-y-2", styles.identity)}>
            <div className="flex flex-wrap items-center gap-2">
              {team.seed ? <Badge variant="secondary">Seed {team.seed}</Badge> : null}
              <h3 className="text-2xl font-bold tracking-tight">
                <TeamNameWithLogo teamName={team.name} logoSize={34} />
              </h3>
            </div>
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{team.conference}</span>
              {" • "}
              <span className="font-semibold text-foreground">
                {formatRecord(team.record.wins, team.record.losses)}
              </span>
            </p>
            {team.tags.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {team.tags.map((tag) => (
                  <Badge
                    key={`${tag.type}:${tag.label}`}
                    variant="outline"
                    className={teamTagBadgeClass(tag)}
                  >
                    {tag.label}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          )}
          <RatingGauges team={team} teams={teams} opponent={opponent} season={season} className={styles.ratings} section={chartSection} />
        </div>}

        {active && (!phone || phoneSection === "rankings") && <div className={cn("space-y-3", styles.core)}>
          {phone && <div>
            <p className="font-semibold">{team.name} · {formatRecord(team.record.wins, team.record.losses)}</p>
            <p className="text-sm text-muted-foreground">{[team.conference, team.seed ? `Seed ${team.seed}` : null, ...team.tags.map(tag => tag.label)].filter(Boolean).join(" · ")}</p>
          </div>}
          <h4 className={cn("text-base font-semibold", showCommittee && "min-[72rem]:sr-only")}>Core Metrics</h4>
          {showCommittee ? (
            <CommitteeMetrics compact team={team} opponent={opponent} part={phone ? "core" : "all"} className="min-[72rem]:col-span-full" />
          ) : <>
          <div className="rounded-md border p-3">
              <p className="text-center text-sm font-semibold">Predictive</p>
              <div className={cn("mt-2 grid grid-cols-2 gap-2", archived ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
                {predictiveCompareMetrics.map((metric) => {
                  const value = metric.value(team);
                  return (
                    <div key={metric.label} className="space-y-1 text-center">
                      <p className="text-xs text-muted-foreground">{metric.label}</p>
                      <p className={cn("text-base font-medium", metricClass(team, opponent, metric))}>
                        {formatRank(value)}
                      </p>
                    </div>
                  );
                })}
              </div>
          </div>

          <div className={cn("grid gap-3 md:grid-cols-3", styles.secondaryMetrics)}>
            <div className="rounded-md border p-3">
              <p className="text-center text-sm font-semibold">Resume</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {resumeCompareMetrics.map((metric) => {
                  const value = metric.value(team);
                  return (
                    <div key={metric.label} className="space-y-1 text-center">
                      <p className="text-xs text-muted-foreground">{metric.label}</p>
                      <p className={cn("text-base font-medium", metricClass(team, opponent, metric))}>
                        {value == null ? "-" : (metric.format ?? formatRank)(value)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-md border p-3">
              <p className="text-center text-sm font-semibold">Offense</p>
              <div className="mt-2 space-y-1 text-center">
                <p className="text-xs text-muted-foreground">{sideCompareMetrics[0].label}</p>
                <p
                  className={cn(
                    "text-base font-medium",
                    metricClass(team, opponent, sideCompareMetrics[0]),
                  )}
                >
                  {archived ? formatRank(sideCompareMetrics[0].value(team))
                    : formatRankedRating(team.torvik?.adjoe, team.torvik?.offenseRank)}
                </p>
              </div>
            </div>

            <div className="rounded-md border p-3">
              <p className="text-center text-sm font-semibold">Defense</p>
              <div className="mt-2 space-y-1 text-center">
                <p className="text-xs text-muted-foreground">{sideCompareMetrics[1].label}</p>
                <p
                  className={cn(
                    "text-base font-medium",
                    metricClass(team, opponent, sideCompareMetrics[1]),
                  )}
                >
                  {archived ? formatRank(sideCompareMetrics[1].value(team))
                    : formatRankedRating(team.torvik?.adjde, team.torvik?.defenseRank)}
                </p>
              </div>
            </div>
          </div>
          </>}
        </div>}
        {showCommittee && active && phone && phoneSection === "quads" && (
          <CommitteeMetrics compact part="quads" team={team} opponent={opponent} />
        )}
        {!showCommittee && active && (!phone || phoneSection === "quads") && <div className={cn("space-y-3", styles.quads)}>
          <h4 className="text-base font-semibold">Quad Records</h4>
          <div className="grid gap-2 sm:grid-cols-4">
            <div className="rounded-md border p-3 text-center">
              <p className="text-xs text-muted-foreground">Q1</p>
              <p className="text-lg font-semibold">
                {formatQuadRecord(team.resumeMetrics.q1Wins, team.resumeMetrics.q1Losses)}
              </p>
            </div>
            <div className="rounded-md border p-3 text-center">
              <p className="text-xs text-muted-foreground">Q2</p>
              <p className="text-lg font-semibold">
                {formatQuadRecord(team.resumeMetrics.q2Wins, team.resumeMetrics.q2Losses)}
              </p>
            </div>
            <div className="rounded-md border p-3 text-center">
              <p className="text-xs text-muted-foreground">Q3</p>
              <p className="text-lg font-semibold">
                {formatQuadRecord(team.resumeMetrics.q3Wins, team.resumeMetrics.q3Losses)}
              </p>
            </div>
            <div className="rounded-md border p-3 text-center">
              <p className="text-xs text-muted-foreground">Q4</p>
              <p className="text-lg font-semibold">
                {formatQuadRecord(team.resumeMetrics.q4Wins, team.resumeMetrics.q4Losses)}
              </p>
            </div>
          </div>
        </div>}
        <div hidden={phone && phoneSection !== "notes"}>
          {loadingNotesByTeamId[team.id] !== false ? (
            <div className="rounded-lg border p-4 text-sm text-muted-foreground">Loading notes...</div>
          ) : (
            <TeamNotes
              key={team.id}
              teamId={team.id}
              initialNotes={notesByTeamId[team.id] ?? []}
              editable={false}
              allowQuickComment={season === currentBasketballSeason()}
              quickCommentTarget={phone ? (team.id === leftTeamId ? leftCommentTarget : rightCommentTarget) : null}
              onNoteAdded={recordAddedNote}
              className={styles.notes}
              notesListClassName="max-h-72 space-y-3 overflow-y-auto pr-1"
            />
          )}
        </div>
      </section>
    );
  }

  function recordAddedNote(note: TeamNote) {
    setNotesByTeamId((notes) => ({
      ...notes,
      [note.teamId]: prependTeamNote(notes[note.teamId] ?? [], note),
    }));
  }

  return (
    <Tabs value={view} onValueChange={setView} className={cn(tabStyles.tabs, styles.compare)}>
      <div className={styles.toolbar}>
        <TabsList className={tabStyles.tabList} aria-label="Comparison view">
          <TabsTrigger value="side-by-side">Side by Side</TabsTrigger>
          <TabsTrigger value="direct" disabled={!teamA || !teamB}>Compare Directly</TabsTrigger>
          <TabsTrigger value="lineups" disabled={!teamA || !teamB}>Compare lineups</TabsTrigger>
        </TabsList>
        <div className={cn("flex flex-wrap items-center gap-2", styles.pickers, showTeamSwitch && styles.teamSwitch)} role="group" aria-label="Matchup teams">
          {([["left", teamA], ["right", teamB]] as const).map(([slot, team]) => {
            const addLabel = slot === "left" ? "Add first team" : "Add second team";
            if (showTeamSwitch && team) {
              const selected = team.id === activeTeam?.id;
              return <div key={slot} className={styles.teamSlot} style={selected ? teamColorFill(team.teamColor) : undefined}>
                <button type="button" aria-label={`Show ${team.name} sheet`} aria-pressed={selected}
                  onClick={() => setActiveSlot(slot)}>
                  <TeamNameWithLogo teamName={team.name} logoSize={24} />
                </button>
                <button type="button" aria-label={`Change ${team.name}`} aria-haspopup="dialog"
                  ref={button => { pickerButtons.current[slot] = button; }}
                  aria-expanded={isPickerOpen && pickerSlot === slot}
                  onClick={event => openPicker(slot, event.currentTarget)}><ChevronDown aria-hidden="true" /></button>
              </div>;
            }
            return (
              <Button key={slot} type="button" variant="outline" size="sm"
                ref={button => { pickerButtons.current[slot] = button; }}
                disabled={slot === "right" && !teamA}
                aria-haspopup="dialog" aria-expanded={isPickerOpen && pickerSlot === slot}
                aria-label={team ? `Change ${team.name}` : addLabel}
                onClick={(event) => openPicker(slot, event.currentTarget)}>
                {team ? <><TeamNameWithLogo teamName={team.name} /><ChevronDown aria-hidden="true" /></>
                  : <><Plus aria-hidden="true" />{addLabel}</>}
              </Button>
            );
          })}
        </div>
        {hasCommitteeView && teamA && showMetricsSwitch && <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <MetricsViewSwitch view={metricsView} onChange={setMetricsView} />
          {showCommittee && <CommitteeSourceNote team={teamA} opponent={teamB} />}
        </div>}
      </div>
      <TabsContent value="side-by-side" forceMount hidden={view !== "side-by-side"} className="min-w-0 space-y-5 data-[state=inactive]:hidden">
        {bracketGameId && season ? (
          bettingGame ? (
            <BettingPanel game={bettingGame} teams={teams} loading={isBettingLoading} error={bettingError} />
          ) : (
            <section className="rounded-lg border bg-card p-4">
              <h4 className="text-base font-semibold">Betting Context</h4>
              {isBettingLoading ? (
                <p className="mt-1 text-sm text-muted-foreground">Loading betting lines...</p>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  {bettingError ?? "No betting row found for this matchup yet."}
                </p>
              )}
            </section>
          )
        ) : null}
        {bracketState && (projectedTravelA || projectedTravelB) ? (
          <section className="rounded-lg border bg-card p-4">
            <h4 className="text-base font-semibold">{bracketState.year} Travel Distance Projection</h4>
            <p className="mt-1 text-xs text-muted-foreground">
              Assumes each selected team keeps advancing through its bracket path.
            </p>
            <div className="mt-3 space-y-2">
              {projectedTravelA && teamA ? (
                <CompareTravelLine
                  teamName={teamA.name}
                  teamTravelHref={`/teams/${encodeURIComponent(teamA.id)}?travelSeason=${bracketState.year}#tournament-travel`}
                  projection={projectedTravelA}
                  highlightedGameId={bracketGameId}
                  accentColor={teamColorInk(teamA.teamColor)}
                />
              ) : null}
              {projectedTravelB && teamB ? (
                <CompareTravelLine
                  teamName={teamB.name}
                  teamTravelHref={`/teams/${encodeURIComponent(teamB.id)}?travelSeason=${bracketState.year}#tournament-travel`}
                  projection={projectedTravelB}
                  highlightedGameId={bracketGameId}
                  accentColor={teamColorInk(teamB.teamColor)}
                />
              ) : null}
              <div className="rounded-md border p-2 text-sm">
                <p className="text-xs text-muted-foreground">Travel gap to this point</p>
                <p className="font-semibold">
                  {(() => {
                    const aThrough = projectedTravelA
                      ? travelMilesThroughGame(projectedTravelA, bracketGameId)
                      : null;
                    const bThrough = projectedTravelB
                      ? travelMilesThroughGame(projectedTravelB, bracketGameId)
                      : null;
                    const a = aThrough ? (aThrough.miles ?? aThrough.knownMiles) : undefined;
                    const b = bThrough ? (bThrough.miles ?? bThrough.knownMiles) : undefined;
                    if (a === undefined || b === undefined) {
                      return "Need both teams to calculate travel gap to this point.";
                    }
                    const delta = a - b;
                    if (delta === 0) {
                      return `${teamA?.name ?? "Team A"} and ${teamB?.name ?? "Team B"} have traveled the same distance to this point of the tournament.`;
                    }
                    const leaderName = delta > 0 ? (teamA?.name ?? "Team A") : (teamB?.name ?? "Team B");
                    const trailingName = delta > 0 ? (teamB?.name ?? "Team B") : (teamA?.name ?? "Team A");
                    return `${leaderName} has traveled ${Math.abs(delta).toLocaleString()} more miles than ${trailingName} to this point of the tournament.`;
                  })()}
                </p>
              </div>
            </div>
            {missingBracketLocations.length > 0 ? (
              <p className="mt-2 text-xs text-amber-800">
                Missing site coordinates: {missingBracketLocations.join(", ")}
              </p>
            ) : null}
          </section>
        ) : null}

        {teamA ? (
          <div className={cn("grid gap-4", teamB && "md:grid-cols-2", phone && styles.phoneSheet)}>
            {phone && <div className={styles.sectionControl} ref={sectionControl}>
              <select aria-label="Team sheet section" value={sectionIndex} onChange={e => changeSection(Number(e.target.value))}>
                {sheetSections.map((section, index) => <option key={section.id} value={index}>{section.label}</option>)}
              </select>
              <span>{sectionIndex + 1} of {sheetSections.length}</span>
            </div>}
            {teamSheet(teamA, teamB)}
            {teamB && teamSheet(teamB, teamA)}
            {phone && <nav className={styles.sectionNav} aria-label="Team sheet sections">
              <button type="button" disabled={!previousSection} aria-label={previousSection ? `Previous section: ${previousSection.label}` : "Previous section"}
                onClick={() => changeSection(sectionIndex - 1)}><ChevronLeft aria-hidden="true" /> {previousSection?.label ?? "Previous"}</button>
              <button type="button" disabled={!nextSection} aria-label={nextSection ? `Next section: ${nextSection.label}` : "Next section"}
                onClick={() => changeSection(sectionIndex + 1)}>{nextSection?.label ?? "Next"} <ChevronRight aria-hidden="true" /></button>
            </nav>}
          </div>
        ) : (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Choose your first team to see its sheet, then add an opponent to compare.</p>
        )}

      </TabsContent>
      <TabsContent value="direct" className="min-w-0 space-y-3">
        {teamA && teamB && <DirectCompareRadar teams={teams} teamA={teamA} teamB={teamB} />}
        {showCommittee && teamA && teamB && <CommitteeComparison teamA={teamA} teamB={teamB} />}
      </TabsContent>
      <TabsContent value="lineups" forceMount hidden={view !== "lineups"} className="min-w-0 data-[state=inactive]:hidden">
        {teamA && teamB && (
          <div data-court-surface className="rounded-lg border bg-card p-3 sm:p-5">
            {season === currentBasketballSeason() ? (
              <LineupWorkspace key={`${season}-${teamA.id}-${teamB.id}`}
                team={teamA} opponent={teamB} season={season} activeSeason={view === "lineups"} />
            ) : <p className="text-sm text-muted-foreground">Lineup data is unavailable for this season.</p>}
          </div>
        )}
      </TabsContent>
      <Dialog open={isPickerOpen} onOpenChange={setIsPickerOpen}>
        <DialogContent ref={setPickerPanel} tabIndex={-1} className={cn("max-h-[calc(100dvh-1rem)] overflow-y-auto sm:max-w-2xl", styles.pickerDialog)}
          onOpenAutoFocus={event => {
            if (window.matchMedia("(width < 48rem), (pointer: coarse) and (height < 32rem)").matches) {
              event.preventDefault();
              if (event.target instanceof HTMLElement) event.target.focus({ preventScroll: true });
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = pickerTrigger.current?.isConnected ? pickerTrigger.current : pickerButtons.current[pickerSlot];
            (trigger?.disabled ? pickerButtons.current.left : trigger)?.focus({ preventScroll: true });
          }}>
          <DialogHeader>
            <DialogTitle>{selectedPickerTeam ? `Change ${selectedPickerTeam.name}` : pickerSlot === "left" ? "Add first team" : "Add second team"}</DialogTitle>
            <DialogDescription>
              Search by team name, conference, or tags and pick one team.
            </DialogDescription>
          </DialogHeader>

          <div className={cn("space-y-3", styles.pickerBody)}>
            <Input
              aria-label="Search teams"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search teams..."
            />

            <div className={cn("max-h-80 overflow-y-auto rounded-md border", styles.pickerResults)}
              role="region" aria-label="Team results" tabIndex={0}>
              {filteredTeams.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">No teams found.</p>
              ) : (
                <div className="divide-y">
                  {filteredTeams.map((team) => (
                    <button
                      key={team.id}
                      type="button"
                      className="flex w-full items-center justify-between gap-2 px-3 py-3 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                      onClick={() => selectTeam(team.id)}
                    >
                      <span className="font-medium">
                        <TeamNameWithLogo teamName={team.name} />
                      </span>
                      <span className="text-xs text-muted-foreground">{team.conference}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {selectedPickerTeam && (
              <Button type="button" variant="ghost" size="sm" onClick={() => removeTeam(pickerSlot)}>
                <XIcon aria-hidden="true" /> Remove {selectedPickerTeam.name}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </Tabs>
  );
}
