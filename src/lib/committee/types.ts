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

export type CommitteeWorkbook = {
  byTeamId: Record<string, CommitteeEntry>;
  /** Only Combined Analytics has a games-through date. */
  gamesThrough?: string;
  conferenceIds: string[];
};

export type CommitteeSnapshot = CommitteeWorkbook & {
  season: number;
  sourceUrl: string;
  /** Time this export passed validation, independent of the date in A1. */
  checkedAt: string;
  /** First time the app observed this exact set of validated values. */
  firstSeenAt: string;
  source: "live" | "seed";
};
