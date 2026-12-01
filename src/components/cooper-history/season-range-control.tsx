import { useId, useRef, useState } from "react";
import { mobileLayoutQuery } from "@/components/ui/use-mobile-layout";
import { normalizeHistoryRange } from "@/lib/cooper-history/range";
import styles from "./history-cards.module.css";

interface SeasonRangeControlProps {
  seasons: number[];
  range: [number, number];
  onChange: (from: number, to: number, commit: boolean) => void;
  onCommit: () => void;
  deferPhoneDrag?: boolean;
}

export function SeasonRangeControl({ seasons, range, onChange, onCommit, deferPhoneDrag }: SeasonRangeControlProps) {
  const id = useId();
  const dragging = useRef(false);
  const pending = useRef<[number, number] | null>(null);
  const [draft, setDraft] = useState<[number, number] | null>(null);
  function finishDrag() {
    if (!dragging.current) return;
    dragging.current = false;
    if (pending.current) {
      const [from, to] = pending.current;
      pending.current = null;
      setDraft(null);
      onChange(from, to, true);
    } else {
      onCommit();
    }
  }
  const [from, to] = draft ?? range;
  const count = seasons.indexOf(to) - seasons.indexOf(from) + 1;

  return (
    <fieldset className={styles.controls}>
      <legend className="sr-only">Season range</legend>
      <div className={styles.rangeSummary}>
        <h2>Season range</h2>
        <p>{count} {count === 1 ? "season" : "seasons"} selected</p>
      </div>
      {(["Start", "End"] as const).map((label, index) => {
        const isStart = index === 0;
        const current = isStart ? from : to;
        const inputId = `${id}-${label}`;
        function update(year: number, commit = true) {
          const next = isStart ? Math.min(year, to) : Math.max(year, from);
          const years: [number, number] = [isStart ? next : from, isStart ? to : next];
          if (!commit && pending.current) {
            pending.current = years;
            setDraft(years);
          } else {
            onChange(...years, commit);
          }
          return next;
        }

        return (
          <div key={label} className={styles.yearControl}>
            <div className={styles.yearRow}>
              <label htmlFor={inputId}>{label} season</label>
              <input
                key={current}
                id={inputId}
                type="number"
                inputMode="numeric"
                min={isStart ? seasons[0] : from}
                max={isStart ? to : seasons[seasons.length - 1]}
                defaultValue={current}
                onBlur={(event) => {
                  const input = event.currentTarget;
                  const value = input.value.trim();
                  if (!/^\d+$/.test(value)) {
                    input.value = String(current);
                    return;
                  }
                  const [year] = normalizeHistoryRange(value, value, seasons);
                  input.value = String(update(year));
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") event.currentTarget.value = String(current);
                  if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
                }}
              />
            </div>
            <input
              className={styles.slider}
              type="range"
              aria-label={`Adjust ${label.toLowerCase()} season`}
              aria-valuetext={String(current)}
              disabled={seasons.length < 2}
              min={0}
              max={seasons.length - 1}
              value={seasons.indexOf(current)}
              onPointerDown={(event) => {
                dragging.current = true;
                if (deferPhoneDrag && window.matchMedia(mobileLayoutQuery).matches) pending.current = range;
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              onLostPointerCapture={finishDrag}
              onBlur={finishDrag}
              onChange={(event) => update(seasons[event.currentTarget.valueAsNumber], !dragging.current)}
            />
          </div>
        );
      })}
    </fieldset>
  );
}
