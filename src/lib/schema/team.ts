import { z } from "zod";
import type { CommitteeEntry } from "@/lib/committee/types";
import { TEAM_COLOR_HEX_PATTERN } from "@/lib/team-color";

const teamColorSchema = z.string().regex(TEAM_COLOR_HEX_PATTERN, "Must be a 6-digit hex color");
const latitudeSchema = z.number().min(-90).max(90);
const longitudeSchema = z.number().min(-180).max(180);

export const teamRecordSchema = z.object({
  wins: z.number().int().min(0),
  losses: z.number().int().min(0),
});

export const predictiveMetricsSchema = z.object({
  netRanking: z.number().nullable(),
  kenpomAdjEm: z.number().nullable(),
  evanMiyaRank: z.number().nullable().optional(),
  bartTorvikRank: z.number().nullable(),
  offenseAdj: z.number().nullable(),
  defenseAdj: z.number().nullable(),
  offRank: z.number().nullable().optional(),
  defRank: z.number().nullable().optional(),
  tempoRank: z.number().nullable().optional(),
  overallRating: z.number().nullable().optional(),
  offenseRating: z.number().nullable().optional(),
  defenseRating: z.number().nullable().optional(),
  tempoRating: z.number().nullable().optional(),
  pace: z.number().nullable().optional(),
  twoFgPct: z.number().nullable().optional(),
  threeFgPct: z.number().nullable().optional(),
  ftPct: z.number().nullable().optional(),
  eFgPct: z.number().nullable().optional(),
  ftRate: z.number().nullable().optional(),
  threePRate: z.number().nullable().optional(),
  ftRateD: z.number().nullable().optional(),
  threePRateD: z.number().nullable().optional(),
  eFgPctD: z.number().nullable().optional(),
  twoFgPctD: z.number().nullable().optional(),
  threeFgPctD: z.number().nullable().optional(),
  aRateD: z.number().nullable().optional(),
  orPct: z.number().nullable().optional(),
  drPct: z.number().nullable().optional(),
  toPct: z.number().nullable().optional(),
  toPctD: z.number().nullable().optional(),
  aRate: z.number().nullable().optional(),
});

export const cbbdStatsSchema = z.object({
  season: z.number().int(),
  fetchedAt: z.string().datetime({ offset: true }),
  record: teamRecordSchema,
  metrics: predictiveMetricsSchema.pick({
    pace: true,
    twoFgPct: true, threeFgPct: true, ftPct: true, eFgPct: true,
    ftRate: true, threePRate: true, ftRateD: true, threePRateD: true,
    eFgPctD: true, twoFgPctD: true, threeFgPctD: true, aRateD: true,
    orPct: true, drPct: true, toPct: true, toPctD: true, aRate: true,
  }),
});

export const cbbdRatingsSchema = z.object({
  season: z.number().int(),
  fetchedAt: z.string().datetime({ offset: true }),
  rank: z.number().int().positive().nullable(),
  offenseRank: z.number().int().positive().nullable(),
  defenseRank: z.number().int().positive().nullable(),
  net: z.number().nullable(),
  offense: z.number().nullable(),
  defense: z.number().nullable(),
});

export const resumeMetricsSchema = z.object({
  q1Wins: z.number().int().min(0),
  q1Losses: z.number().int().min(0),
  q2Wins: z.number().int().min(0).optional(),
  q2Losses: z.number().int().min(0).optional(),
  q3Wins: z.number().int().min(0).optional(),
  q3Losses: z.number().int().min(0).optional(),
  q4Wins: z.number().int().min(0).optional(),
  q4Losses: z.number().int().min(0).optional(),
  wab: z.number().nullable().optional(),
  kpi: z.number().nullable().optional(),
});

const winCount = z.number().int().nonnegative();
export const torvikEntrySchema = z.object({
  rank: z.number().int().positive(),
  adjoe: z.number().positive(), adjde: z.number().positive(),
  offenseRank: z.number().int().positive(), defenseRank: z.number().int().positive(),
});

export const ncaaTeamSheetEntrySchema = z.object({
  netRank: z.number().int().positive(),
  wabRank: z.number().int().positive(),
  wab: z.number(),
  q1Wins: winCount, q1Losses: winCount,
  q2Wins: winCount, q2Losses: winCount,
  q3Wins: winCount, q3Losses: winCount,
  q4Wins: winCount, q4Losses: winCount,
});

export const teamTagTypeSchema = z.enum(["strength", "weakness"]);

export const teamTagSchema = z.object({
  label: z.string().trim().min(1),
  type: teamTagTypeSchema,
});

export const teamSheetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  conference: z.string().min(1),
  record: teamRecordSchema,
  predictiveMetrics: predictiveMetricsSchema,
  resumeMetrics: resumeMetricsSchema,
  tags: z.array(teamTagSchema).default([]),
  seed: z.number().int().min(1).max(16).optional(),
  teamColor: teamColorSchema.nullable().default(null),
  homeCityState: z.string().trim().min(1).nullable().optional(),
  homeLat: latitudeSchema.nullable().optional(),
  homeLng: longitudeSchema.nullable().optional(),
  updatedAt: z.string().datetime(),
});

export const teamSchema = teamSheetSchema.extend({
  // A displayed season can be awaiting its first NCAA report.
  resumeMetrics: resumeMetricsSchema.partial({ q1Wins: true, q1Losses: true }),
  ncaaSheet: ncaaTeamSheetEntrySchema.extend({ season: z.number().int(), asOf: z.iso.date(), gamesThrough: z.iso.date().optional() }).optional(),
  torvik: torvikEntrySchema.extend({ season: z.number().int(), asOf: z.iso.date() }).optional(),
  cbbdStats: cbbdStatsSchema.optional(),
  cbbdRatings: cbbdRatingsSchema.optional(),
  firstD1Season: z.number().int().nullish(),
  lastD1Season: z.number().int().nullish(),
});

export const teamInputSchema = teamSheetSchema.omit({
  updatedAt: true,
});

export const teamsFileSchema = z.array(teamSchema);

export type CommitteeSourceInfo = {
  season: number;
  sourceUrl: string;
  source: "live" | "seed";
  gamesThrough?: string;
  conferenceCount: number;
  fromConference: boolean;
  checkOverdue: boolean;
  checkedAt: string;
  firstSeenAt: string;
  matched: number;
  rosterSize: number;
  netCompared: number;
  netDifferences: number;
  ncaaAsOf?: string;
  ncaaGamesThrough?: string;
};

// Workbook metrics are a read-only overlay on the season's team sheet.
export type Team = z.infer<typeof teamSchema> & {
  committee?: CommitteeEntry;
  committeeSource?: CommitteeSourceInfo;
};
export type TeamInput = z.infer<typeof teamInputSchema>;
export type TeamTag = z.infer<typeof teamTagSchema>;
export type TeamTagType = z.infer<typeof teamTagTypeSchema>;

export const metricDisplayOrder = [
  {
    key: "netRanking",
    label: "NET Ranking",
    lowerIsBetter: true,
    group: "predictive" as const,
  },
  {
    key: "kenpomAdjEm",
    label: "KenPom AdjEM",
    lowerIsBetter: false,
    group: "predictive" as const,
  },
  {
    key: "evanMiyaRank",
    label: "EvanMiya Rank",
    lowerIsBetter: true,
    group: "predictive" as const,
  },
  {
    key: "bartTorvikRank",
    label: "Bart Torvik Rank",
    lowerIsBetter: true,
    group: "predictive" as const,
  },
  {
    key: "offenseAdj",
    label: "Adj Offense",
    lowerIsBetter: false,
    group: "predictive" as const,
  },
  {
    key: "defenseAdj",
    label: "Adj Defense",
    lowerIsBetter: true,
    group: "predictive" as const,
  },
  {
    key: "offRank",
    label: "Off Rank",
    lowerIsBetter: true,
    group: "predictive" as const,
  },
  {
    key: "defRank",
    label: "Def Rank",
    lowerIsBetter: true,
    group: "predictive" as const,
  },
  {
    key: "tempoRank",
    label: "Tempo Rank",
    lowerIsBetter: true,
    group: "predictive" as const,
  },
  {
    key: "overallRating",
    label: "Overall Rating",
    lowerIsBetter: false,
    group: "predictive" as const,
  },
  {
    key: "offenseRating",
    label: "Offense Rating",
    lowerIsBetter: false,
    group: "predictive" as const,
  },
  {
    key: "defenseRating",
    label: "Defense Rating",
    lowerIsBetter: false,
    group: "predictive" as const,
  },
  {
    key: "tempoRating",
    label: "Tempo Rating",
    lowerIsBetter: false,
    group: "predictive" as const,
  },
  {
    key: "q1Wins",
    label: "Q1 Wins",
    lowerIsBetter: false,
    group: "resume" as const,
  },
  {
    key: "q1Losses",
    label: "Q1 Losses",
    lowerIsBetter: true,
    group: "resume" as const,
  },
] as const;

export type MetricDefinition = (typeof metricDisplayOrder)[number];
