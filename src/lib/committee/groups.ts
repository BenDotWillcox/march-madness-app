export const committeeMetricGroups = [
  { id: "predictive", label: "Predictive Metrics", keys: ["kenpom", "bpi", "torvik"] },
  { id: "efficiency", label: "Torvik Efficiencies", keys: ["adjoe", "adjde"] },
  { id: "resume", label: "Resume", keys: ["sor", "kpi", "wabRank", "wab"] },
  { id: "net", label: "NET", keys: ["net"] },
  { id: "quad", label: "Quad Records", keys: ["q1", "q2", "q3", "q4"] },
] as const;

export type CommitteeMetricKey = (typeof committeeMetricGroups)[number]["keys"][number];

export const committeeMetricLabels = {
  kenpom: "KenPom", bpi: "BPI", torvik: "Torvik",
  adjoe: "AdjOE", adjde: "AdjDE",
  sor: "SOR", kpi: "KPI", wabRank: "WAB RK", wab: "WAB",
  net: "NET", q1: "Q1", q2: "Q2", q3: "Q3", q4: "Q4",
} as const satisfies Record<CommitteeMetricKey, string>;
