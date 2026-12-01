"use client";

import { Maximize, Minimize, Plus, SlidersHorizontal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BOARD_KEY, mergeChanges, readPicks } from "./board-storage";
import { ManagePicks } from "./manage-picks";
import { PickGrid } from "./pick-grid";
import { sampleBoard } from "./sample-picks";
import { MAX_PICKS, type BoardTeam, type CourtsidePick } from "./types";
import styles from "./scoreboard.module.css";

const sampleLabel = "Sample board · Simulated scores and lines";

export function Scoreboard({ teams }: { teams: BoardTeam[] }) {
  const [picks, setPicks] = useState<CourtsidePick[] | null>(null);
  const [sample, setSample] = useState(false);
  const [size, setSize] = useState(5);
  const [editing, setEditing] = useState(false);
  const [room, setRoom] = useState(false);
  const [notice, setNotice] = useState("");
  const saved = useRef<string | null>(null);
  const shell = useRef<HTMLElement>(null);
  const screenButton = useRef<HTMLButtonElement>(null);
  const { picks: samples, views: sampleViews } = useMemo(() => sampleBoard(teams), [teams]);
  const showingSample = sample && samples.length > 0;
  const visible = showingSample ? samples.slice(0, size) : picks ?? [];
  const count = `${visible.length} ${visible.length === 1 ? "pick" : "picks"}`;

  useEffect(() => {
    function restore() {
      try {
        const raw = localStorage.getItem(BOARD_KEY);
        saved.current = raw;
        const restored = readPicks(raw);
        setPicks(restored ?? []);
        setSample(restored === null);
        setNotice("");
      } catch {
        setPicks((previous) => previous ?? []);
        setNotice("This browser couldn’t read its saved board. You can still enter picks here.");
      }
    }
    function sync(event: StorageEvent) {
      if (event.key === BOARD_KEY || event.key === null) restore();
    }
    restore();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function savePicks(next: CourtsidePick[]) {
    let updated = next;
    let message = "";
    try {
      const raw = localStorage.getItem(BOARD_KEY);
      if (raw !== saved.current) {
        const latest = readPicks(raw) ?? [];
        updated = mergeChanges(picks ?? [], next, latest);
        if (updated.length > MAX_PICKS) {
          setPicks(latest);
          saved.current = raw;
          setNotice("Another tab filled the board. Remove a pick to make room.");
          return;
        }
      }
      const value = JSON.stringify(updated);
      localStorage.setItem(BOARD_KEY, value);
      saved.current = value;
    } catch {
      message = "Your picks are on screen. This browser couldn’t save them for your next visit.";
    }
    setNotice(message);
    setSample(false);
    setPicks(updated);
  }

  const leaveRoom = useCallback(() => {
    setRoom(false);
    if (document.fullscreenElement === shell.current) {
      void document.exitFullscreen().catch(() => {});
    }
    requestAnimationFrame(() => screenButton.current?.focus());
  }, []);

  useEffect(() => {
    if (!room) return;
    function onKey(event: KeyboardEvent) { if (event.key === "Escape") leaveRoom(); }
    function onScreenChange() { if (!document.fullscreenElement) leaveRoom(); }
    document.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onScreenChange);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onScreenChange);
    };
  }, [room, leaveRoom]);

  function enterRoom() {
    setRoom(true);
    // The viewport layout also works on devices or embedded browsers without native fullscreen.
    if (document.fullscreenEnabled) void shell.current?.requestFullscreen?.().catch(() => {});
  }

  return (
    <section className={styles.shell} data-room={room || undefined} ref={shell} aria-label="Courtside scoreboard">
      {room ? (
        <div className={styles.roomBar}>
          <span><strong>Courtside</strong><span aria-hidden="true"> / </span>{showingSample ? sampleLabel : count}</span>
          <button autoFocus type="button" onClick={leaveRoom}><Minimize size={14} aria-hidden="true" />Exit full screen</button>
        </div>
      ) : (
        <header className={styles.toolbar}>
          <div>
            <h1>Courtside scoreboard</h1>
            <p>
              {picks === null ? "Loading board…" : showingSample ? sampleLabel : `${count} · Your board on this device`}
              {!!picks?.length && samples.length > 0 && (
                <button type="button" className={styles.boardLink} onClick={() => setSample(!showingSample)}>
                  {showingSample ? "Show my board" : "Show sample board"}
                </button>
              )}
            </p>
          </div>
          <div className={styles.actions}>
            {showingSample && (
              <label className={styles.sampleSize}>Sample size
                <select aria-label="Sample size" value={Math.min(size, samples.length)} onChange={(event) => setSize(Number(event.target.value))}>
                  {samples.map((row, i) => <option key={row.id} value={i + 1}>{i + 1} {i === 0 ? "pick" : "picks"}</option>)}
                </select>
              </label>
            )}
            <button type="button" id="courtside-manage-button" className={styles.edit} disabled={picks === null || teams.length < 2} onClick={() => setEditing(true)}>
              {picks?.length ? <SlidersHorizontal size={16} /> : <Plus size={17} />}
              {picks?.length ? "Manage picks" : "Add picks"}
            </button>
            <button type="button" ref={screenButton} className={styles.screen} onClick={enterRoom} disabled={!visible.length}>
              <Maximize size={16} aria-hidden="true" />Full screen
            </button>
          </div>
        </header>
      )}
      {notice && !room && <p className={styles.notice} role="status">{notice}</p>}
      <div className={styles.display}>
        {visible.length > 0 ? <PickGrid picks={visible} teams={teams} views={showingSample ? sampleViews : {}} room={room} /> : (
          <div className={styles.empty}>
            {picks !== null && (
              <>
                <h2>Your board is empty</h2>
                <p>Add a matchup and the pick from your ticket to get started.</p>
                {samples.length > 0 && <button type="button" onClick={() => setSample(true)}>Show sample board</button>}
              </>
            )}
          </div>
        )}
      </div>
      {editing && <ManagePicks picks={picks ?? []} teams={teams} onChange={savePicks} onClose={() => setEditing(false)} />}
    </section>
  );
}
