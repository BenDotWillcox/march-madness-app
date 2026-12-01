"use client";

import type { ReactNode } from "react";
import { Rotation } from "./rotation-panel";
import { LineupWorkspace, type LineupTeam } from "./lineup-workspace";
import type { LeagueBenchmarks } from "@/lib/scouting/league-benchmarks";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScoringPanel } from "./scoring-panel";
import type { ScoringMedians } from "@/lib/scouting/scoring-mix";
import type { TeamScouting } from "@/lib/scouting/team-scouting";
import styles from "./scouting-tabs.module.css";
import tabStyles from "@/components/ui/court-tabs.module.css";

type ScoutingTabsProps = {
  data: TeamScouting | null; scoringMedians: ScoringMedians | null; league: LeagueBenchmarks | null; team: LineupTeam;
  children: ReactNode; season: number; activeSeason: boolean;
};

export function ScoutingTabs({ data, scoringMedians, league, children, team, season, activeSeason }: ScoutingTabsProps) {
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
      <TabsContent value="scoring"><ScoringPanel teamName={team.name} profile={data?.scoring} medians={scoringMedians} /></TabsContent>
    </Tabs>
  );
}
