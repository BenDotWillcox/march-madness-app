"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeHistoryRange } from "@/lib/cooper-history/range";
import type { HistoryRanking } from "@/lib/cooper-history/rankings";

type Range = [number, number];
type Axis = "from" | "to";

// One request supplies every stop of a slider with its opposite endpoint fixed.
// Store only top-25 results and share in-flight requests during the same drag.
class RankingWindows {
  private rows = new Map<string, HistoryRanking[]>();
  private requests = new Map<string, Promise<void>>();

  constructor(range: Range, rankings: HistoryRanking[]) {
    this.rows.set(range.join("-"), rankings);
  }

  get(range: Range) {
    return this.rows.get(range.join("-"));
  }

  load(axis: Axis, [from, to]: Range) {
    const query = axis === "from" ? `vary=from&to=${to}` : `vary=to&from=${from}`;
    const existing = this.requests.get(query);
    if (existing) return existing;
    const request = fetch(`/api/cooper-history/rankings?${query}`).then(async (response) => {
      if (!response.ok) throw new Error("Could not load Cooper rankings");
      const { windows }: { windows: Record<string, HistoryRanking[]> } = await response.json();
      for (const [year, rows] of Object.entries(windows)) {
        this.rows.set(axis === "from" ? `${year}-${to}` : `${from}-${year}`, rows);
      }
    }).catch((error) => {
      this.requests.delete(query);
      throw error;
    });
    this.requests.set(query, request);
    return request;
  }
}

function saveRange([from, to]: Range) {
  const url = new URL(window.location.href);
  if (url.searchParams.get("from") === String(from) && url.searchParams.get("to") === String(to)) return;
  url.searchParams.set("from", String(from));
  url.searchParams.set("to", String(to));
  window.history.replaceState(null, "", url);
}

export function useHistoryRankings(seasons: number[], initialRange: Range, initialRankings: HistoryRanking[]) {
  const [cache] = useState(() => new RankingWindows(initialRange, initialRankings));
  const [range, setRange] = useState(initialRange);
  const [shown, setShown] = useState({ range: initialRange, rows: initialRankings });
  const [failed, setFailed] = useState(false);
  const selection = useRef(initialRange);

  const select = useCallback((next: Range) => {
    const axis: Axis = next[1] === selection.current[1] ? "from" : "to";
    selection.current = next;
    setRange(next);
    setFailed(false);
    const cached = cache.get(next);
    if (cached) {
      setShown({ range: next, rows: cached });
      return;
    }
    cache.load(axis, next).then(() => {
      if (selection.current !== next) return;
      const rows = cache.get(next);
      if (rows) setShown({ range: next, rows });
      else setFailed(true);
    }).catch(() => {
      if (selection.current === next) setFailed(true);
    });
  }, [cache]);

  useEffect(() => {
    // Warm both controls on arrival. After a drag, warm the opposite slider
    // once the new anchor settles instead of downloading it for every tick.
    const timer = window.setTimeout(() => {
      for (const axis of ["from", "to"] as const) {
        cache.load(axis, range).catch(() => { /* A user selection can retry. */ });
      }
    }, range === initialRange ? 0 : 250);
    return () => window.clearTimeout(timer);
  }, [cache, initialRange, range]);

  useEffect(() => {
    function restore() {
      const params = new URLSearchParams(window.location.search);
      const next = normalizeHistoryRange(params.get("from"), params.get("to"), seasons);
      if (next[0] !== selection.current[0] || next[1] !== selection.current[1]) select(next);
    }
    // Back from another section can remount cached server props after popstate fired.
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [seasons, select]);

  return {
    range, shown, failed,
    changeRange(from: number, to: number, commit: boolean) {
      const next: Range = [from, to];
      if (from !== selection.current[0] || to !== selection.current[1]) select(next);
      if (commit) saveRange(next);
    },
    commitRange() { saveRange(selection.current); },
    retry() { select([...selection.current]); },
  };
}
