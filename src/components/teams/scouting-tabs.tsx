"use client";

import type { ReactNode } from "react";
import { Rotation } from "./rotation-panel";
import { LineupWorkspace, type LineupTeam } from "./lineup-workspace";
import type { LeagueBenchmarks } from "@/lib/scouting/league-benchmarks";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { TeamScouting } from "@/lib/scouting/team-scouting";
import styles from "./scouting-tabs.module.css";
import tabStyles from "@/components/ui/court-tabs.module.css";

function number(value: number | null | undefined) {
  return value == null ? "—" : value.toFixed(1);
}

function Empty({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}

function Scoring({ data }: { data: TeamScouting | null }) {
  const profile = data?.scoring;
  if (!profile || profile.games < 1) return <Empty>Scoring breakdowns are unavailable for this team and season.</Empty>;
  const rows = [
    ["Points in the paint", profile.offense.paintPerGame, profile.defense.paintPerGame],
    ["Fast-break points", profile.offense.fastBreakPerGame, profile.defense.fastBreakPerGame],
    ["Points off turnovers", profile.offense.offTurnoversPerGame, profile.defense.offTurnoversPerGame],
  ] as const;
  const max = Math.max(1, ...rows.flatMap(([, off, def]) => [off ?? 0, def ?? 0]));
  return (
    <section className={styles.group}>
      <div className={styles.panelHeader}><div><h3>How they score</h3><p>Season averages across {profile.games} {profile.games === 1 ? "game" : "games"}.</p></div></div>
      <div className={styles.statGrid}>
        {([
          ["Points scored", profile.offense.pointsPerGame, "per game"],
          ["Points allowed", profile.defense.pointsPerGame, "per game"],
          ["Pace", profile.pace, "possessions per 40 minutes"],
        ] as const).map(([label, value, unit]) => (
          <div className={styles.stat} key={label}><h4>{label}</h4><strong>{number(value)}</strong><small>{unit}</small></div>
        ))}
      </div>
      <table className={styles.bars}>
        <caption className={styles.srOnly}>Points per game by scoring category</caption>
        <thead><tr><th scope="col">Points per game</th><th scope="col">Team</th><th scope="col">Opponent</th></tr></thead>
        <tbody>{rows.map(([label, offense, defense]) => (
          <tr key={label}><th scope="row">{label}</th>{[offense, defense].map((value, i) => (
            <td key={i}><strong>{number(value)}</strong><span className={styles.track} aria-hidden="true">
              <i data-opponent={i === 1 || undefined} style={{ width: `${(value ?? 0) / max * 100}%` }} />
            </span></td>
          ))}</tr>
        ))}</tbody>
      </table>
      <p className={styles.note}>A basket can count in several categories, such as a fast-break layup after a steal.</p>
    </section>
  );
}

type ScoutingTabsProps = {
  data: TeamScouting | null; league: LeagueBenchmarks | null; team: LineupTeam;
  children: ReactNode; season: number; activeSeason: boolean;
};

export function ScoutingTabs({ data, league, children, team, season, activeSeason }: ScoutingTabsProps) {
  return (
    <Tabs defaultValue="core" className={tabStyles.tabs}>
      <TabsList className={tabStyles.tabList} aria-label="Team sheet sections">
        <TabsTrigger value="core">Core Metrics</TabsTrigger>
        <TabsTrigger value="rotation">Rotation</TabsTrigger>
        <TabsTrigger value="lineups">Lineup Data</TabsTrigger>
        <TabsTrigger value="scoring">How They Score</TabsTrigger>
      </TabsList>
      <TabsContent value="core" className={styles.core}>{children}</TabsContent>
      <TabsContent value="rotation"><Rotation data={data} teamId={team.id} season={season} activeSeason={activeSeason} /></TabsContent>
      <TabsContent value="lineups"><LineupWorkspace team={team} initial={data} league={league} season={season} activeSeason={activeSeason} /></TabsContent>
      <TabsContent value="scoring"><Scoring data={data} /></TabsContent>
    </Tabs>
  );
}
