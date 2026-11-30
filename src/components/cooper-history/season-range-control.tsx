import { useId } from "react";
import { normalizeHistoryRange } from "@/lib/cooper-history/range";
import styles from "./history-cards.module.css";

interface SeasonRangeControlProps {
  seasons: number[];
  range: [number, number];
  onChange: (from: number, to: number) => void;
}

export function SeasonRangeControl({ seasons, range, onChange }: SeasonRangeControlProps) {
  const id = useId();
  const [from, to] = range;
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
        const current = range[index];
        const inputId = `${id}-${label}`;
        function update(year: number) {
          const next = isStart ? Math.min(year, to) : Math.max(year, from);
          onChange(isStart ? next : from, isStart ? to : next);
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
              onChange={(event) => update(seasons[event.currentTarget.valueAsNumber])}
            />
          </div>
        );
      })}
    </fieldset>
  );
}
