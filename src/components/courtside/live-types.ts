export type PickView = {
  status: "Live" | "Scheduled";
  detail: string;
  scoreA: number | null;
  scoreB: number | null;
  liveLine: string;
  tone: "green" | "yellow" | "red" | "neutral";
  comparison: string;
  source: string;
};
