export type CommitteeEntry = {
  net: number;
  kpi: number;
  bpi: number;
  sor: number;
  kenpom: number;
  torvik: number;
  /** National rank. The signed value lives on the NCAA report. */
  wab: number;
  average: number;
  resumeAverage: number;
  qualityAverage: number;
};

export type CommitteeTeam = { id: string; name: string };

export type CommitteeSnapshot = {
  byTeamId: Record<string, CommitteeEntry>;
  season: number;
  sourceUrl: string;
  modifiedAt: string;
  checkedAt: string;
  source: "live" | "seed";
};
