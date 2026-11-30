"use client";

import Image from "next/image";
import { RotateCw } from "lucide-react";
import { type CSSProperties, useState } from "react";
import type { HistoryRanking } from "@/lib/cooper-history/rankings";
import { getHistoryTeam } from "@/lib/cooper-history/teams";
import { AnimatedRankings } from "./animated-rankings";
import { SeasonRangeControl } from "./season-range-control";
import { useHistoryRankings } from "./use-history-rankings";
import styles from "./history-cards.module.css";

type HistoryCardsProps = {
  seasons: number[];
  initialRange: [number, number];
  initialRankings: HistoryRanking[];
};

const formatTotal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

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
    <li data-team={entry.team}>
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
            <span className={styles.calculation}>{formatTotal.format(entry.totalElo)} total Elo</span>
            <span className={styles.metricLabel}>÷ {entry.observedSeasons} observed {seasons}</span>
            <span className={styles.backAverage}>{average} average Elo</span>
            <span className={styles.cardFooter}><span>{coverage}% coverage</span><RotateCw aria-hidden="true" size={14} /></span>
          </span>
        </span>
      </button>
    </li>
  );
}

export function HistoryCards({ seasons, initialRange, initialRankings }: HistoryCardsProps) {
  const { range, shown, failed, changeRange, commitRange, retry } = useHistoryRankings(seasons, initialRange, initialRankings);
  const pending = range[0] !== shown.range[0] || range[1] !== shown.range[1];
  const period = shown.range[0] === shown.range[1] ? shown.range[0] : shown.range.join("–");

  return (
    <div className={styles.explorer}>
      <SeasonRangeControl seasons={seasons} range={range} onChange={changeRange} onCommit={commitRange} />
      <div className={styles.resultsHeader}>
        <h2>Top 25 teams</h2>
        <p>Average Elo across observed seasons · {period}</p>
      </div>
      {failed && (
        <p className={styles.status} role="alert">
          Couldn’t load rankings for this range. <button type="button" onClick={retry}>Try again</button>
        </p>
      )}
      <div aria-busy={pending && !failed}>
        <AnimatedRankings className={styles.grid}>
          {shown.rows.map((entry, index) => (
            <RankingCard key={entry.team} entry={entry} rank={index + 1} range={shown.range} />
          ))}
        </AnimatedRankings>
      </div>
    </div>
  );
}
