export type CommitteeEntry = {
  net: number | null;
  kpi: number | null;
  bpi: number | null;
  sor: number | null;
  kenpom: number | null;
  torvik: number | null;
  wab: number | null;
  average: number | null;
  resumeAverage: number | null;
  qualityAverage: number | null;
};

export type CommitteeTeam = { id: string; name: string };

export type CommitteeSnapshot = {
  byTeamId: Record<string, CommitteeEntry>;
  season: number;
  sourceUrl: string;
  /** Time this data passed validation. The workbook does not supply a publication date. */
  checkedAt: string;
  /** First time the app observed this exact set of validated values. */
  firstSeenAt: string;
  source: "live" | "seed";
};
