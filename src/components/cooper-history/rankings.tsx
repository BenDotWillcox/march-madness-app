"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { RotateCw } from "lucide-react";
import { type CSSProperties, useEffect, useState } from "react";
import { normalizeHistoryRange } from "@/lib/cooper-history/range";
import type { HistoryRanking } from "@/lib/cooper-history/rankings";
import { getHistoryTeam } from "@/lib/cooper-history/teams";
import { SeasonRangeControl } from "./season-range-control";
import styles from "./history-cards.module.css";

type HistoryCardsProps = {
  seasons: number[];
  initialRange: [number, number];
  initialRankings: HistoryRanking[];
};

function RankingCard({ entry, rank, range }: { entry: HistoryRanking; rank: number; range: [number, number] }) {
  const team = getHistoryTeam(entry.team);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [suppressHover, setSuppressHover] = useState(false);
  const flipped = pinned || (hovered && !suppressHover);
  const average = entry.averageElo.toFixed(2);
  const coverage = Math.round(entry.observedSeasons / entry.rangeSeasons * 100);
  const seasons = entry.observedSeasons === 1 ? "season" : "seasons";
  const period = range[0] === range[1] ? String(range[0]) : range.join("–");
  const sample = `${entry.observedSeasons} of ${entry.rangeSeasons} seasons`;

  return (
    <li>
      <button
        type="button"
        className={styles.card}
        style={{ "--school": team.color } as CSSProperties}
        aria-label={`Rank ${rank}, ${entry.team}, average Elo ${average}. ${sample}, ${coverage}% coverage. ${flipped ? `Total Elo ${entry.totalElo.toFixed(2)}. Show front` : "Show calculation"}`}
        aria-expanded={flipped}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setHovered(true);
        }}
        onPointerLeave={() => {
          setHovered(false);
          setSuppressHover(false);
        }}
        onClick={() => {
          setPinned(!flipped);
          setSuppressHover(flipped);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setPinned(false);
            setSuppressHover(true);
          }
        }}
      >
        <span className={styles.faces} data-flipped={flipped}>
          <span className={styles.face} aria-hidden={flipped}>
            <span className={styles.cardTop}>
              <span className={styles.rank}>#{rank}</span>
              {team.logo && team.logo !== failedLogo && (
                <Image
                  src={team.logo}
                  alt=""
                  height={48}
                  width={48}
                  className={styles.logo}
                  unoptimized
                  onError={() => setFailedLogo(team.logo)}
                />
              )}
            </span>
            <span className={styles.teamName}>{entry.team}</span>
            <span className={styles.elo}>{average}</span>
            <span className={styles.metricLabel}>Average Elo</span>
            <span className={styles.cardFooter}>
              <span>{entry.observedSeasons}/{entry.rangeSeasons} seasons · {coverage}%</span>
              <RotateCw aria-hidden="true" size={14} />
            </span>
          </span>
          <span className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
            <span className={styles.backHeader}><span>#{rank}</span><span>{period}</span></span>
            <span className={styles.teamName}>{entry.team}</span>
            <span className={styles.calculation}>{entry.totalElo.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} total Elo</span>
            <span className={styles.metricLabel}>÷ {entry.observedSeasons} observed {seasons}</span>
            <span className={styles.backAverage}>{average} average Elo</span>
            <span className={styles.cardFooter}><span>{coverage}% coverage</span><RotateCw aria-hidden="true" size={14} /></span>
          </span>
        </span>
      </button>
    </li>
  );
}

type RankingResult = { query: string; rankings: HistoryRanking[] | null };

export function HistoryCards({ seasons, initialRange, initialRankings }: HistoryCardsProps) {
  const params = useSearchParams();
  const range = seasons.length
    ? normalizeHistoryRange(params.get("from"), params.get("to"), seasons)
    : initialRange;
  const query = `from=${range[0]}&to=${range[1]}`;
  const initialQuery = `from=${initialRange[0]}&to=${initialRange[1]}`;
  const [result, setResult] = useState<RankingResult | null>(null);
  const previousQuery = result?.query;
  const currentRows = query === initialQuery ? initialRankings : result?.query === query ? result.rankings : undefined;

  useEffect(() => {
    if (query === initialQuery || query === previousQuery) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/cooper-history/rankings?${query}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Rankings request failed");
        const data: { rankings: HistoryRanking[] } = await response.json();
        if (!Array.isArray(data.rankings)) throw new Error("Rankings response missing");
        if (!controller.signal.aborted) setResult({ query, rankings: data.rankings });
      } catch {
        if (!controller.signal.aborted) setResult({ query, rankings: null });
      }
    }, 140);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [initialQuery, previousQuery, query]);

  function changeRange(from: number, to: number) {
    if (from === range[0] && to === range[1]) return;
    const url = new URL(window.location.href);
    url.searchParams.set("from", String(from));
    url.searchParams.set("to", String(to));
    window.history.replaceState(null, "", url);
  }

  return (
    <div className={styles.explorer}>
      {seasons.length > 0 && <SeasonRangeControl seasons={seasons} range={range} onChange={changeRange} />}
      <div className={styles.resultsHeader}>
        <h2>Top 25 teams</h2>
        <p>Ranked by average Elo across observed seasons.</p>
      </div>
      {currentRows === undefined ? (
        <p className={styles.status} role="status">Updating rankings…</p>
      ) : currentRows === null ? (
        <div className={styles.status} role="alert">
          Couldn’t load rankings for this range. <button type="button" onClick={() => setResult(null)}>Try again</button>
        </div>
      ) : currentRows.length === 0 ? (
        <p className={styles.status} role="status">No teams have ratings in this season range.</p>
      ) : (
        <ol className={styles.grid} aria-label="Teams ranked by average Elo">
          {currentRows.map((entry, index) => (
            <RankingCard key={`${query}-${entry.team}`} entry={entry} rank={index + 1} range={range} />
          ))}
        </ol>
      )}
    </div>
  );
}
