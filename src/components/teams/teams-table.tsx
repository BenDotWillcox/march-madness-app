"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import "./directory-table.css";
import { useMobileLayout } from "@/components/ui/use-mobile-layout";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TeamNameWithLogo } from "@/components/teams/team-name-with-logo";
import { CommitteeSourceNote, MetricsViewSwitch, useMetricsView } from "@/components/teams/metrics-view-switch";
import { formatRank, formatRecord } from "@/lib/format";
import { committeeMetricGroups, committeeMetricLabels, type CommitteeMetricKey } from "@/lib/committee/groups";
import type { Team } from "@/lib/schema/team";
import { formatWab } from "@/lib/metrics/team-season";

type CommitteeKey = keyof NonNullable<Team["committee"]>;
type SortKey =
  | "name"
  | "conference"
  | "record"
  | "net"
  | "cbbdRank"
  | "torvik"
  | "offense"
  | "defense"
  | "wab"
  | "wabRank"
  | `committee.${CommitteeKey}`;
type SortDirection = "asc" | "desc";

function formatQuadRecord(wins?: number, losses?: number) {
  if (wins === undefined || losses === undefined) {
    return "-";
  }

  return `${wins}-${losses}`;
}

type DirectoryColumn = {
  label: string;
  width: string;
  sortKey?: SortKey;
  source?: "net" | "cbbd" | "torvik" | "kenpom" | "espn";
  committeeKey?: CommitteeKey;
  description?: string;
  value: (team: Team) => ReactNode;
};

type ColumnGroup = { id: string; label: string; phoneLabel: string; columns: DirectoryColumn[] };
const adjustedOffense: DirectoryColumn = {
  label: "ADJOE", description: "Bart Torvik adjusted points scored per 100 possessions",
  sortKey: "offense", width: "4.75rem", source: "torvik", value: t => t.torvik?.adjoe.toFixed(1),
};
const adjustedDefense: DirectoryColumn = {
  label: "ADJDE", description: "Bart Torvik adjusted points allowed per 100 possessions",
  sortKey: "defense", width: "4.75rem", source: "torvik", value: t => t.torvik?.adjde.toFixed(1),
};
const wabValue: DirectoryColumn = {
  label: committeeMetricLabels.wab, description: "NCAA Wins Above Bubble", sortKey: "wab", width: "4.5rem",
  value: t => t.ncaaSheet && formatWab(t.ncaaSheet.wab),
};

function quadColumn(key: "q1" | "q2" | "q3" | "q4"): DirectoryColumn {
  return {
    label: committeeMetricLabels[key], width: "3rem",
    value: team => formatQuadRecord(team.resumeMetrics[`${key}Wins`], team.resumeMetrics[`${key}Losses`]),
  };
}
const quadColumns = { q1: quadColumn("q1"), q2: quadColumn("q2"), q3: quadColumn("q3"), q4: quadColumn("q4") };

const classicGroups: ColumnGroup[] = [
  {
    id: "profile", label: "Team profile", phoneLabel: "Profile",
    columns: [
      { label: "Team", sortKey: "name", width: "var(--team-column-width)", value: (t) => <TeamNameWithLogo teamName={t.name} logoSize={30} /> },
      { label: "Conference", sortKey: "conference", width: "7.5rem", value: (t) => t.conference },
      { label: "Record", sortKey: "record", width: "4.5rem", value: (t) => formatRecord(t.record.wins, t.record.losses) },
    ],
  },
  {
    id: "predictive", label: "Predictive rankings", phoneLabel: "Predictive",
    columns: [
      { label: "NET", description: "NCAA Evaluation Tool rank", sortKey: "net", width: "3.75rem", source: "net", value: (t) => formatRank(t.predictiveMetrics.netRanking) },
      { label: "CBBD", description: "CollegeBasketballData adjusted net efficiency rank", sortKey: "cbbdRank", width: "4.5rem", source: "cbbd", value: (t) => formatRank(t.cbbdRatings?.rank) },
      { label: "T-Rank", description: "Bart Torvik overall rank", sortKey: "torvik", width: "4.75rem", source: "torvik", value: (t) => formatRank(t.torvik?.rank) },
      adjustedOffense,
      adjustedDefense,
    ],
  },
  {
    id: "resume", label: "Résumé", phoneLabel: "Résumé",
    columns: [
      { label: "WAB Rk", description: "NCAA Wins Above Bubble rank", sortKey: "wabRank", width: "5.125rem", value: (t) => formatRank(t.ncaaSheet?.wabRank) },
      wabValue,
    ],
  },
  {
    id: "quad", label: "Quad records", phoneLabel: "Quads",
    columns: Object.values(quadColumns),
  },
];

function committeeRankColumn(
  key: Exclude<CommitteeKey, "average" | "resumeAverage" | "qualityAverage">,
  width: string, description: string, source?: DirectoryColumn["source"],
): Omit<DirectoryColumn, "label"> {
  return {
    width, description, source, sortKey: `committee.${key}`, committeeKey: key,
    value: team => formatRank(team.committee?.[key]),
  };
}

const committeeColumns: Record<CommitteeMetricKey, Omit<DirectoryColumn, "label">> = {
  kenpom: committeeRankColumn("kenpom", "5.25rem", "KenPom rank", "kenpom"),
  bpi: committeeRankColumn("bpi", "3.75rem", "ESPN Basketball Power Index rank", "espn"),
  torvik: committeeRankColumn("torvik", "4.75rem", "Bart Torvik rank", "torvik"),
  adjoe: adjustedOffense,
  adjde: adjustedDefense,
  sor: committeeRankColumn("sor", "3.75rem", "ESPN Strength of Record rank"),
  kpi: committeeRankColumn("kpi", "3.75rem", "Kevin Pauga Index rank"),
  wabRank: committeeRankColumn("wab", "5.125rem", "Wins Above Bubble rank"),
  wab: wabValue,
  net: committeeRankColumn("net", "3.75rem", "NCAA Evaluation Tool rank", "net"),
  ...quadColumns,
};
const phoneLabels = { predictive: "Predictive", efficiency: "Efficiencies", resume: "Resume", net: "NET", quad: "Quads" };
const committeeGroups: ColumnGroup[] = [
  classicGroups[0],
  ...committeeMetricGroups.map(({ id, label, keys }) => ({
    id, label, phoneLabel: phoneLabels[id],
    columns: keys.map(key => ({ ...committeeColumns[key], label: committeeMetricLabels[key] })),
  })),
];

function directoryColumns(visibleGroups: ColumnGroup[]) {
  return visibleGroups.flatMap(group => group.columns.map((column, index) => ({
    ...column,
    group: group.id,
    startsGroup: index === 0 && group.id !== "profile",
  })));
}

export function TeamsTable({ teams }: { teams: Team[] }) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [preferredView, setView] = useMetricsView();
  const sourceTeam = teams.find(team => team.committeeSource);
  const view = sourceTeam ? preferredView : "classic";
  const groups = view === "committee" ? committeeGroups : classicGroups;
  const mobile = useMobileLayout();
  const [mobileGroup, setMobileGroup] = useState("all");
  const groupId = mobile && groups.some(group => group.id === mobileGroup) ? mobileGroup : "all";
  const visibleGroups = useMemo(() => {
    if (groupId === "all") return groups;
    return groups.flatMap(group => {
      if (group.id === groupId) return [group];
      if (group.id === "profile") return [{ ...group, label: "Team", columns: group.columns.slice(0, 1) }];
      return [];
    });
  }, [groupId, groups]);
  const columns = useMemo(() => directoryColumns(visibleGroups), [visibleGroups]);
  const [sortByView, setSortByView] = useState<Record<typeof view, { key: SortKey; direction: SortDirection }>>({
    classic: { key: "net", direction: "asc" },
    committee: { key: "committee.average", direction: "asc" },
  });
  const { key: sortKey, direction: sortDirection } = sortByView[view];
  const committeeSortKey = sortKey === "committee.average" ? "average"
    : groups.flatMap(group => group.columns).find(column => column.sortKey === sortKey)?.committeeKey;

  // Keep the profile title centered over the visible part of its group, down
  // to the width of the frozen team column as the other profile fields leave.
  useEffect(() => {
    const viewport = scrollRef.current;
    const profile = viewport?.querySelector<HTMLElement>('thead [data-group="profile"]');
    const team = viewport?.querySelector<HTMLElement>("thead [data-team-column]");
    if (!viewport || !profile || !team) return;

    let maxCollapse = 0;
    let last = -1;
    const sync = () => {
      const collapse = Math.min(Math.max(0, viewport.scrollLeft), maxCollapse);
      if (collapse === last) return;
      last = collapse;
      profile.style.setProperty("--profile-collapse", `${collapse}px`);
    };
    const measure = () => {
      maxCollapse = Math.max(0, profile.offsetWidth - team.offsetWidth);
      sync();
    };
    viewport.scrollLeft = 0;
    const observer = new ResizeObserver(measure);
    observer.observe(profile);
    observer.observe(team);
    measure();
    viewport.addEventListener("scroll", sync, { passive: true });
    return () => {
      observer.disconnect();
      viewport.removeEventListener("scroll", sync);
    };
  }, [groupId, view]);

  function handleSort(nextKey: SortKey) {
    const descending = sortKey === nextKey ? sortDirection === "asc" : nextKey === "offense" || nextKey === "wab";
    setSortByView(current => ({ ...current, [view]: { key: nextKey, direction: descending ? "desc" : "asc" } }));
  }

  const filteredTeams = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const nextTeams = teams.filter((team) => {
      if (!normalizedQuery) {
        return true;
      }

      return (
        team.name.toLowerCase().includes(normalizedQuery) ||
        team.conference.toLowerCase().includes(normalizedQuery)
      );
    });

    const sorted = [...nextTeams].sort((a, b) => {
      const direction = sortDirection === "desc" ? -1 : 1;
      const numericSort = (aValue?: number | null, bValue?: number | null) => {
        if (aValue == null || bValue == null) {
          return Number(aValue == null) - Number(bValue == null) || a.name.localeCompare(b.name);
        }
        return direction * (aValue - bValue) || a.name.localeCompare(b.name);
      };

      if (committeeSortKey) {
        return numericSort(a.committee?.[committeeSortKey], b.committee?.[committeeSortKey]);
      }

      if (sortKey === "conference") {
        return direction * (a.conference.localeCompare(b.conference) || a.name.localeCompare(b.name));
      }

      if (sortKey === "record") {
        const aWinPct =
          a.record.wins + a.record.losses === 0
            ? -1
            : a.record.wins / (a.record.wins + a.record.losses);
        const bWinPct =
          b.record.wins + b.record.losses === 0
            ? -1
            : b.record.wins / (b.record.wins + b.record.losses);

        return direction * (bWinPct - aWinPct || b.record.wins - a.record.wins) || a.name.localeCompare(b.name);
      }

      if (sortKey === "net") {
        return numericSort(a.predictiveMetrics.netRanking, b.predictiveMetrics.netRanking);
      }

      if (sortKey === "cbbdRank") {
        return numericSort(a.cbbdRatings?.rank, b.cbbdRatings?.rank);
      }

      if (sortKey === "torvik") {
        return numericSort(a.torvik?.rank, b.torvik?.rank);
      }

      if (sortKey === "offense") {
        return numericSort(a.torvik?.adjoe, b.torvik?.adjoe);
      }

      if (sortKey === "defense") {
        return numericSort(a.torvik?.adjde, b.torvik?.adjde);
      }

      if (sortKey === "wab") {
        return numericSort(a.ncaaSheet?.wab, b.ncaaSheet?.wab);
      }

      if (sortKey === "wabRank") {
        return numericSort(a.ncaaSheet?.wabRank, b.ncaaSheet?.wabRank);
      }

      return direction * a.name.localeCompare(b.name);
    });

    return sorted;
  }, [query, sortDirection, sortKey, teams, committeeSortKey]);

  return (
    <section aria-label="Team directory" className="directory-panel" data-court-panel>
      <div className="directory-toolbar">
        <label className="directory-search">
          <Search aria-hidden="true" size={17} />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search teams or conferences"
            aria-label="Search teams or conferences"
            type="search"
            className="h-10 bg-white pl-10"
          />
        </label>
        {sourceTeam && <div className="directory-view-switch"><MetricsViewSwitch view={view} onChange={setView} /></div>}
        <label className="directory-metric-group">
          Metric group
          <select value={groupId} onChange={event => setMobileGroup(event.target.value)}>
            {groups.map(group => <option key={group.id} value={group.id}>{group.phoneLabel}</option>)}
            <option value="all">All columns</option>
          </select>
        </label>
        <p className="directory-count" aria-live="polite"><strong>{filteredTeams.length}</strong>{query.trim() ? ` of ${teams.length}` : ""} teams</p>
      </div>
      {view === "committee" && sourceTeam && <div className="directory-source-note">
        <CommitteeSourceNote info={sourceTeam.committeeSource} directory />
        {sortKey === "committee.average" && <span className="text-xs text-muted-foreground">Sorted by average rank</span>}
      </div>}

      <Table
        data-view={groupId}
        data-metrics={view}
        className="directory-table"
        aria-label="Team rankings and records"
        containerProps={{
          ref: scrollRef,
          className: "directory-scroll",
          role: "region",
          "aria-label": "Scrollable team rankings",
          tabIndex: 0,
        }}
      >
        {visibleGroups.map((group) => (
          <colgroup key={group.id}>
            {group.columns.map((column) => <col key={column.label} style={{ width: column.width }} />)}
          </colgroup>
        ))}
        <TableHeader>
          <TableRow className="directory-groups">
            {visibleGroups.map((group) => (
              <TableHead scope="colgroup" colSpan={group.columns.length} data-group={group.id} key={group.id}>
                <span>{group.label}</span>
              </TableHead>
            ))}
          </TableRow>
          <TableRow className="directory-labels">
            {columns.map(({ label, sortKey: key, source, description, group, startsGroup }) => (
              <TableHead
                key={label}
                scope="col"
                data-group={group}
                data-group-start={startsGroup || undefined}
                data-source={source}
                data-team-column={key === "name" || undefined}
                aria-sort={key === sortKey ? (sortDirection === "asc" ? "ascending" : "descending") : undefined}
              >
                {key ? (
                  <button type="button" title={description} onClick={() => handleSort(key)}>
                    {label}
                    <span className="directory-sort-indicator" aria-hidden="true">
                      {sortKey === key && sortDirection === "desc" ? "↓" : "↑"}
                    </span>
                  </button>
                ) : label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredTeams.map((team) => (
            <TableRow
              key={team.id}
              tabIndex={0}
              role="link"
              aria-label={`Open ${team.name} team sheet${view === "committee" && team.committeeSource?.fromConference ? " (undated conference rankings)" : ""}`}
              className="cursor-pointer transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => router.push(`/teams/${team.id}`)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  router.push(`/teams/${team.id}`);
                }
              }}
            >
              {columns.map((column) => (
                <TableCell
                  key={column.label}
                  data-group={column.group}
                  data-group-start={column.startsGroup || undefined}
                  data-team-column={column.sortKey === "name" || undefined}
                  title={column.sortKey === "name" ? team.name : undefined}
                >
                  {column.value(team) ?? "-"}
                  {column.sortKey === "name" && view === "committee" && team.committeeSource?.fromConference &&
                    <sup className="absolute right-1 top-1/2 text-xs text-muted-foreground -translate-y-1/2"
                      title="KenPom, BPI, SOR and KPI are from an undated conference tab">†</sup>}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {filteredTeams.length === 0 && (
            <TableRow><TableCell colSpan={columns.length} className="py-8 text-center">No matching teams found.</TableCell></TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  );
}
