import type { ReactNode } from "react";
import styles from "./history-cards.module.css";

type Props = { title: string; description: string; seasons: number[]; children: ReactNode };

export function HistoryPage({ title, description, seasons, children }: Props) {
  return (
    <div className={`court-layout ${styles.page}`}>
      <header className="court-masthead" data-court-surface>
        <div>
          <p className="court-kicker">Season archive <span>{seasons[0]}–{seasons[seasons.length - 1]}</span></p>
          <h1 className="court-title">{title}</h1>
          <p className="court-deck">{description}</p>
        </div>
      </header>
      {children}
      <footer className={`mt-6 text-sm text-muted-foreground ${styles.credit}`}>
        Historical ratings from{" "}
        <a className="font-medium underline underline-offset-4" href="https://www.natesilver.net/p/cooper-mens-ncaa-basketball-power-ratings">
          Silver Bulletin’s COOPER archive
        </a>.
      </footer>
    </div>
  );
}
