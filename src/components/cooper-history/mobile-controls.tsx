import { ChevronDown } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import styles from "./history-cards.module.css";

export function MobileHistoryControls({ label, summary, children }: {
  label: string; summary: string; children: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className={styles.filterToggle} aria-expanded={open}
        aria-controls={id} onClick={() => setOpen(!open)}>
        <strong>{label}</strong><span>{summary}</span><ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id={id} className={styles.filterBody} data-open={open}>{children}</div>
    </div>
  );
}
