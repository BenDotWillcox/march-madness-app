"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMobileLayout } from "@/components/ui/use-mobile-layout";
import { PencilIcon } from "lucide-react";
import { TeamNameWithLogo } from "@/components/teams/team-name-with-logo";
import { TeamNotes } from "@/components/teams/team-notes";
import { RatingGauges } from "@/components/teams/rating-gauges";
import { CommitteeMetrics } from "@/components/teams/committee-metrics";
import { CommitteeSourceNote, MetricsViewSwitch, useMetricsView } from "@/components/teams/metrics-view-switch";
import { TeamTravelPanel } from "@/components/teams/team-travel-panel";
import { ScoutingTabs } from "@/components/teams/scouting-tabs";
import type { TeamScouting } from "@/lib/scouting/team-scouting";
import type { ScoringMedians } from "@/lib/scouting/scoring-mix";
import type { LeagueBenchmarks } from "@/lib/scouting/league-benchmarks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatRank, formatRankedRating } from "@/lib/format";
import { normalizeTeamColor, teamColorInk } from "@/lib/team-color";
import {
  parseTeamTagsFromEditor,
  serializeTeamTagsForEditor,
  teamTagBadgeClass,
} from "@/lib/tags";
import type { TeamNote } from "@/lib/schema/note";
import type { Team } from "@/lib/schema/team";
import { currentBasketballSeason, formatWab, ncaaReportLabel, teamForSeason, torvikReportLabel, usesImportedRatings } from "@/lib/metrics/team-season";
import type { BracketState } from "@/lib/schema/bracket";

type TeamSheetEditorProps = {
  canCompare: boolean;
  team: Team;
  season: number;
  notes: TeamNote[];
  allTeams: Team[];
  bracketState: BracketState | null;
  scouting: TeamScouting | null;
  league: LeagueBenchmarks | null;
  scoringMedians: ScoringMedians | null;
};

function numberOrNull(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function intOrUndefined(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

function seedOrUndefined(value: string) {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 16 ? parsed : undefined;
}

function nullableCoordinate(value: string, min: number, max: number) {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return null;
  }

  return parsed;
}

export function TeamSheetEditor({
  canCompare, team, season, notes, allTeams, bracketState, scouting, league, scoringMedians,
}: TeamSheetEditorProps) {
  const router = useRouter();
  const mobile = useMobileLayout();
  const [commentSlot, setCommentSlot] = useState<HTMLDivElement | null>(null);
  const displayTeam = teamForSeason(team, season);
  const archivedRatings = usesImportedRatings(season);
  const [metricsView, setMetricsView] = useMetricsView();
  const hasCommitteeView = season === currentBasketballSeason() && allTeams.some(candidate => candidate.committee);
  const showCommittee = hasCommitteeView && metricsView === "committee";
  const snapshot = team.cbbdStats?.season === season ? team.cbbdStats : undefined;

  const [editing, setEditing] = useState(false);
  const editingArchivedMetrics = editing && archivedRatings;
  const [conference, setConference] = useState(team.conference);
  const [wins, setWins] = useState(String(team.record.wins));
  const [losses, setLosses] = useState(String(team.record.losses));
  const [seed, setSeed] = useState(team.seed ? String(team.seed) : "");
  const [teamColor, setTeamColor] = useState(team.teamColor ?? "");
  const [homeCityState, setHomeCityState] = useState(team.homeCityState ?? "");
  const [homeLat, setHomeLat] = useState(team.homeLat?.toString() ?? "");
  const [homeLng, setHomeLng] = useState(team.homeLng?.toString() ?? "");
  const [net, setNet] = useState(team.predictiveMetrics.netRanking?.toString() ?? "");
  const [torvik, setTorvik] = useState(team.predictiveMetrics.bartTorvikRank?.toString() ?? "");
  const [q1Wins, setQ1Wins] = useState(String(team.resumeMetrics.q1Wins));
  const [q1Losses, setQ1Losses] = useState(String(team.resumeMetrics.q1Losses));
  const [q2Wins, setQ2Wins] = useState(team.resumeMetrics.q2Wins?.toString() ?? "");
  const [q2Losses, setQ2Losses] = useState(team.resumeMetrics.q2Losses?.toString() ?? "");
  const [q3Wins, setQ3Wins] = useState(team.resumeMetrics.q3Wins?.toString() ?? "");
  const [q3Losses, setQ3Losses] = useState(team.resumeMetrics.q3Losses?.toString() ?? "");
  const [q4Wins, setQ4Wins] = useState(team.resumeMetrics.q4Wins?.toString() ?? "");
  const [q4Losses, setQ4Losses] = useState(team.resumeMetrics.q4Losses?.toString() ?? "");
  const [wab, setWab] = useState(team.resumeMetrics.wab?.toString() ?? "");
  const [kpi, setKpi] = useState(team.resumeMetrics.kpi?.toString() ?? "");
  const [tags, setTags] = useState(serializeTeamTagsForEditor(team.tags));
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const accentColor = teamColorInk(normalizeTeamColor(teamColor) ?? team.teamColor);
  const parsedTags = useMemo(() => parseTeamTagsFromEditor(tags), [tags]);

  const payload = useMemo(() => {
    return {
      id: team.id,
      name: team.name,
      conference,
      record: {
        wins: Number(wins) || 0,
        losses: Number(losses) || 0,
      },
      predictiveMetrics: {
        ...team.predictiveMetrics,
        netRanking: numberOrNull(net),
        bartTorvikRank: numberOrNull(torvik),
      },
      resumeMetrics: {
        ...team.resumeMetrics,
        q1Wins: Number(q1Wins) || 0,
        q1Losses: Number(q1Losses) || 0,
        q2Wins: intOrUndefined(q2Wins),
        q2Losses: intOrUndefined(q2Losses),
        q3Wins: intOrUndefined(q3Wins),
        q3Losses: intOrUndefined(q3Losses),
        q4Wins: intOrUndefined(q4Wins),
        q4Losses: intOrUndefined(q4Losses),
        wab: numberOrNull(wab),
        kpi: numberOrNull(kpi),
      },
      tags: parsedTags,
      seed: seedOrUndefined(seed),
      teamColor: normalizeTeamColor(teamColor),
      homeCityState: homeCityState.trim() ? homeCityState.trim() : null,
      homeLat: nullableCoordinate(homeLat, -90, 90),
      homeLng: nullableCoordinate(homeLng, -180, 180),
    };
  }, [
    conference,
    kpi,
    losses,
    net,
    q1Losses,
    q1Wins,
    q2Losses,
    q2Wins,
    q3Losses,
    q3Wins,
    q4Losses,
    q4Wins,
    seed,
    teamColor,
    homeCityState,
    homeLat,
    homeLng,
    team,
    parsedTags,
    torvik,
    wab,
    wins,
  ]);

  function resetForm() {
    setConference(team.conference);
    setWins(String(team.record.wins));
    setLosses(String(team.record.losses));
    setSeed(team.seed ? String(team.seed) : "");
    setTeamColor(team.teamColor ?? "");
    setHomeCityState(team.homeCityState ?? "");
    setHomeLat(team.homeLat?.toString() ?? "");
    setHomeLng(team.homeLng?.toString() ?? "");
    setNet(team.predictiveMetrics.netRanking?.toString() ?? "");
    setTorvik(team.predictiveMetrics.bartTorvikRank?.toString() ?? "");
    setQ1Wins(String(team.resumeMetrics.q1Wins));
    setQ1Losses(String(team.resumeMetrics.q1Losses));
    setQ2Wins(team.resumeMetrics.q2Wins?.toString() ?? "");
    setQ2Losses(team.resumeMetrics.q2Losses?.toString() ?? "");
    setQ3Wins(team.resumeMetrics.q3Wins?.toString() ?? "");
    setQ3Losses(team.resumeMetrics.q3Losses?.toString() ?? "");
    setQ4Wins(team.resumeMetrics.q4Wins?.toString() ?? "");
    setQ4Losses(team.resumeMetrics.q4Losses?.toString() ?? "");
    setWab(team.resumeMetrics.wab?.toString() ?? "");
    setKpi(team.resumeMetrics.kpi?.toString() ?? "");
    setTags(serializeTeamTagsForEditor(team.tags));
    setStatus("");
  }

  function formatQuadRecord(quad: 1 | 2 | 3 | 4) {
    const wins = displayTeam.resumeMetrics[`q${quad}Wins`];
    const losses = displayTeam.resumeMetrics[`q${quad}Losses`];
    return wins === undefined || losses === undefined ? "-" : `${wins}-${losses}`;
  }

  async function saveTeam() {
    const hasSeedInput = seed.trim().length > 0;
    const parsedSeed = seedOrUndefined(seed);
    if (hasSeedInput && parsedSeed === undefined) {
      setStatus("Seed must be an integer from 1 to 16");
      return;
    }
    if (teamColor.trim().length > 0 && !normalizeTeamColor(teamColor)) {
      setStatus("Team color must be a 6-digit hex code like #1D4ED8");
      return;
    }
    if (homeCityState.trim().length > 0) {
      const lat = nullableCoordinate(homeLat, -90, 90);
      const lng = nullableCoordinate(homeLng, -180, 180);
      if (lat === null || lng === null) {
        setStatus("Home latitude/longitude must be valid numbers when home city is set.");
        return;
      }
    }
    if (homeLat.trim().length > 0 && nullableCoordinate(homeLat, -90, 90) === null) {
      setStatus("Home latitude must be a number between -90 and 90.");
      return;
    }
    if (homeLng.trim().length > 0 && nullableCoordinate(homeLng, -180, 180) === null) {
      setStatus("Home longitude must be a number between -180 and 180.");
      return;
    }

    setSaving(true);
    setStatus("Saving...");

    try {
      const response = await fetch(`/api/teams/${team.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        setStatus("Save failed");
        return;
      }

      setStatus("Saved");
      setEditing(false);
      router.refresh();
    } catch {
      setStatus("Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="space-y-4 rounded-lg border border-t-4 bg-card p-3 md:space-y-6 md:p-4 shadow-sm sm:p-6 lg:space-y-3 lg:p-3"
      style={{ borderTopColor: accentColor }}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-3 lg:space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {seed.trim() ? <Badge variant="secondary">Seed {seed.trim()}</Badge> : null}
            <h2 className="hidden text-4xl font-bold tracking-tight md:block md:text-5xl lg:hidden">
              <TeamNameWithLogo teamName={team.name} logoSize={42} />
            </h2>
            <p className="text-lg font-medium text-muted-foreground md:text-xl lg:text-base">
              <span className="font-bold">{conference}</span> • <span className="font-bold">{snapshot?.record.wins ?? wins}-{snapshot?.record.losses ?? losses}</span>
            </p>
            {!editing && homeCityState.trim() ? (
              <p className="text-sm text-muted-foreground">
                Home Base: <span className="font-medium text-foreground">{homeCityState.trim()}</span>
              </p>
            ) : null}
          </div>
          {snapshot && (
            <p className="text-sm text-muted-foreground">
              {season - 1}–{String(season).slice(-2)} record and matchup stats from CollegeBasketballData.
              {" "}Refreshed <time dateTime={snapshot.fetchedAt}>{new Date(snapshot.fetchedAt).toISOString().slice(0, 10)} UTC</time>.
            </p>
          )}
          {displayTeam.ncaaSheet && <p className="text-sm text-muted-foreground">
            {ncaaReportLabel(displayTeam.ncaaSheet.asOf, displayTeam.ncaaSheet.gamesThrough)} · {showCommittee ? "WAB value and quadrant records" : "NET, WAB and quadrant records"}
          </p>}
          {displayTeam.torvik && <p className="text-sm text-muted-foreground">
            {torvikReportLabel(displayTeam.torvik.asOf)} · {showCommittee ? "" : "T-Rank, "}ADJOE, ADJDE and adjusted margin (ADJOE − ADJDE)
          </p>}
          <div className="flex flex-wrap gap-2">
            {parsedTags.map((tag) => (
              <Badge
                key={`${tag.type}:${tag.label}`}
                variant="outline"
                className={`max-w-full break-all ${teamTagBadgeClass(tag)}`}
              >
                {tag.label}
              </Badge>
            ))}
          </div>

            {editing ? (
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="conference">Conference</Label>
                  <Input
                    id="conference"
                    value={conference}
                    onChange={(event) => setConference(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="seed">Seed</Label>
                  <Input id="seed" value={seed} onChange={(event) => setSeed(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="teamColor">Team Color</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="teamColorPicker"
                      type="color"
                      value={normalizeTeamColor(teamColor) ?? "#888888"}
                      onChange={(event) => setTeamColor(event.target.value.toUpperCase())}
                      className="h-10 w-14 p-1"
                    />
                    <Input
                      id="teamColor"
                      value={teamColor}
                      onChange={(event) => setTeamColor(event.target.value)}
                      placeholder="#1D4ED8"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="wins">{snapshot ? "Saved team sheet wins" : "Wins"}</Label>
                  <Input id="wins" value={wins} onChange={(event) => setWins(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="losses">{snapshot ? "Saved team sheet losses" : "Losses"}</Label>
                  <Input id="losses" value={losses} onChange={(event) => setLosses(event.target.value)} />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="homeCityState">Home City/State</Label>
                  <Input
                    id="homeCityState"
                    value={homeCityState}
                    onChange={(event) => setHomeCityState(event.target.value)}
                    placeholder="Durham, NC"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="homeLat">Home Latitude</Label>
                  <Input
                    id="homeLat"
                    value={homeLat}
                    onChange={(event) => setHomeLat(event.target.value)}
                    placeholder="35.9940"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="homeLng">Home Longitude</Label>
                  <Input
                    id="homeLng"
                    value={homeLng}
                    onChange={(event) => setHomeLng(event.target.value)}
                    placeholder="-78.8986"
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="tags">Tags (comma separated)</Label>
                  <Input
                    id="tags"
                    value={tags}
                    onChange={(event) => setTags(event.target.value)}
                    placeholder="shooting, weakness: turnover rate, transition offense"
                  />
                </div>
              </div>
            ) : null}
          </div>

          <Button
            type="button"
            variant={editing ? "secondary" : "outline"}
            size="icon"
            onClick={() => {
              if (editing) {
                resetForm();
                setEditing(false);
              } else {
                setStatus("");
                setEditing(true);
              }
            }}
            aria-label={editing ? "Exit edit mode" : "Open edit mode"}
          >
            <PencilIcon />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 items-start gap-2 empty:hidden md:hidden">
        {canCompare && <Button asChild size="sm" variant="outline" className="h-10">
          <Link href={{ pathname: "/compare", query: { teamA: team.id, pickOpponent: 1, season } }}>Compare matchup</Link>
        </Button>}
        <div ref={setCommentSlot} className="contents" />
      </div>

      <ScoutingTabs key={`${team.id}-${season}`} data={scouting} team={team} league={league} scoringMedians={scoringMedians}
        season={season} activeSeason={season === currentBasketballSeason()}>
        <RatingGauges team={displayTeam} teams={allTeams} season={season} />
      <div className="space-y-3">
        {hasCommitteeView && <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <MetricsViewSwitch view={metricsView} onChange={setMetricsView} />
          {showCommittee && <CommitteeSourceNote team={displayTeam} />}
        </div>}
        <div className="grid grid-cols-2 gap-2 md:gap-3 lg:grid-cols-12">
          {showCommittee ? <CommitteeMetrics team={displayTeam} className="col-span-2 lg:col-span-8" /> : <>
          <div className="col-span-2 rounded-md border p-3 sm:col-span-1 lg:col-span-5">
            <p className="text-center text-sm font-semibold">Predictive</p>
            <div className={`mt-2 grid gap-2 ${archivedRatings ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-3"}`}>
              <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground">NET</p>
                {editingArchivedMetrics ? (
                  <Input id="net" value={net} onChange={(event) => setNet(event.target.value)} />
                ) : (
                  <p className="text-base font-semibold">{formatRank(displayTeam.predictiveMetrics.netRanking)}</p>
                )}
              </div>
              {archivedRatings && <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground">KenPom</p>
                <p className="text-base font-semibold">{formatRank(displayTeam.predictiveMetrics.kenpomAdjEm)}</p>
              </div>}
              <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground">{archivedRatings ? "EvanMiya" : "CBBD rank"}</p>
                <p className="text-base font-semibold">{formatRank(archivedRatings ? displayTeam.predictiveMetrics.evanMiyaRank : displayTeam.cbbdRatings?.rank)}</p>
              </div>
              <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground">T-Rank</p>
                {editingArchivedMetrics ? (
                  <Input id="torvik" value={torvik} onChange={(event) => setTorvik(event.target.value)} />
                ) : (
                  <p className="text-base font-semibold">{formatRank(displayTeam.predictiveMetrics.bartTorvikRank)}</p>
                )}
              </div>
            </div>
          </div>

          <div className="col-span-2 rounded-md border p-3 sm:col-span-1 lg:col-span-3">
            <p className="text-center text-sm font-semibold">Resume</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground">WAB rank</p>
                {editingArchivedMetrics ? (
                  <Input id="wab" value={wab} onChange={(event) => setWab(event.target.value)} />
                ) : (
                  <p className="text-base font-semibold">{formatRank(displayTeam.resumeMetrics.wab)}</p>
                )}
              </div>
              <div className="space-y-1 text-center">
                <p className="text-xs text-muted-foreground">{archivedRatings ? "KPI" : "WAB"}</p>
                {editingArchivedMetrics ? (
                  <Input id="kpi" value={kpi} onChange={(event) => setKpi(event.target.value)} />
                ) : (
                  <p className="text-base font-semibold">{archivedRatings ? formatRank(numberOrNull(kpi))
                    : displayTeam.ncaaSheet ? formatWab(displayTeam.ncaaSheet.wab) : "—"}</p>
                )}
              </div>
            </div>
          </div>

          </>}
          <div className="rounded-md border p-3 lg:col-span-2">
            <p className="text-center text-sm font-semibold">Offense</p>
            <div className="mt-2 space-y-1 text-center">
              <p className="text-xs text-muted-foreground">{archivedRatings ? "Archived adjusted offense" : "Torvik ADJOE"}</p>
              <p className="text-base font-semibold">
                {archivedRatings ? formatRank(displayTeam.predictiveMetrics.offenseAdj)
                  : formatRankedRating(displayTeam.torvik?.adjoe, displayTeam.torvik?.offenseRank)}
              </p>
            </div>
          </div>

          <div className="rounded-md border p-3 lg:col-span-2">
            <p className="text-center text-sm font-semibold">Defense</p>
            <div className="mt-2 space-y-1 text-center">
              <p className="text-xs text-muted-foreground">{archivedRatings ? "Archived adjusted defense" : "Torvik ADJDE"}</p>
              <p className="text-base font-semibold">
                {archivedRatings ? formatRank(displayTeam.predictiveMetrics.defenseAdj)
                  : formatRankedRating(displayTeam.torvik?.adjde, displayTeam.torvik?.defenseRank)}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-lg font-semibold">Quad Records</h3>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Q1</p>
            {editingArchivedMetrics ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input value={q1Wins} onChange={(event) => setQ1Wins(event.target.value)} placeholder="W" />
                <Input
                  value={q1Losses}
                  onChange={(event) => setQ1Losses(event.target.value)}
                  placeholder="L"
                />
              </div>
            ) : (
              <p className="mt-1 text-lg font-semibold">{formatQuadRecord(1)}</p>
            )}
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Q2</p>
            {editingArchivedMetrics ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input value={q2Wins} onChange={(event) => setQ2Wins(event.target.value)} placeholder="W" />
                <Input
                  value={q2Losses}
                  onChange={(event) => setQ2Losses(event.target.value)}
                  placeholder="L"
                />
              </div>
            ) : (
              <p className="mt-1 text-lg font-semibold">{formatQuadRecord(2)}</p>
            )}
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Q3</p>
            {editingArchivedMetrics ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input value={q3Wins} onChange={(event) => setQ3Wins(event.target.value)} placeholder="W" />
                <Input
                  value={q3Losses}
                  onChange={(event) => setQ3Losses(event.target.value)}
                  placeholder="L"
                />
              </div>
            ) : (
              <p className="mt-1 text-lg font-semibold">{formatQuadRecord(3)}</p>
            )}
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Q4</p>
            {editingArchivedMetrics ? (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input value={q4Wins} onChange={(event) => setQ4Wins(event.target.value)} placeholder="W" />
                <Input
                  value={q4Losses}
                  onChange={(event) => setQ4Losses(event.target.value)}
                  placeholder="L"
                />
              </div>
            ) : (
              <p className="mt-1 text-lg font-semibold">{formatQuadRecord(4)}</p>
            )}
          </div>
        </div>
      </div>

      </ScoutingTabs>
      {bracketState && (
        <TeamTravelPanel key={`${team.id}-${bracketState.year}`} team={team} bracketState={bracketState} allTeams={allTeams} />
      )}

      {editing ? (
        <div className="flex items-center gap-3">
          <Button type="button" onClick={saveTeam} disabled={saving}>
            {saving ? "Saving..." : "Save Team Sheet"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => {
              resetForm();
              setEditing(false);
            }}
          >
            Cancel
          </Button>
          {status ? <p className="text-sm text-muted-foreground">{status}</p> : null}
        </div>
      ) : null}

      <TeamNotes key={team.id} teamId={team.id} initialNotes={notes} editable={editing} allowQuickComment quickCommentTarget={mobile ? commentSlot : null} />
    </div>
  );
}
