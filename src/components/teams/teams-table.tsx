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
import { formatRecord } from "@/lib/format";
import type { Team } from "@/lib/schema/team";
import { formatWab, ncaaReportLabel } from "@/lib/metrics/team-season";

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
  | "kpi";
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
  source?: "net" | "cbbd" | "torvik";
  description?: string;
  value: (team: Team) => ReactNode;
};

const groups: { id: string; label: string; columns: DirectoryColumn[] }[] = [
  {
    id: "profile", label: "Team profile",
    columns: [
      { label: "Team", sortKey: "name", width: "var(--team-column-width)", value: (t) => <TeamNameWithLogo teamName={t.name} logoSize={30} /> },
      { label: "Conference", sortKey: "conference", width: "7.5rem", value: (t) => t.conference },
      { label: "Record", sortKey: "record", width: "4.5rem", value: (t) => formatRecord(t.record.wins, t.record.losses) },
    ],
  },
  {
    id: "predictive", label: "Predictive rankings",
    columns: [
      { label: "NET", description: "NCAA Evaluation Tool rank", sortKey: "net", width: "3.75rem", source: "net", value: (t) => t.predictiveMetrics.netRanking },
      { label: "Torvik", sortKey: "torvik", width: "4.375rem", source: "torvik", value: (t) => t.predictiveMetrics.bartTorvikRank },
      { label: "CBBD", description: "CollegeBasketballData adjusted net efficiency rank", sortKey: "cbbdRank", width: "4.5rem", source: "cbbd", value: (t) => t.cbbdRatings?.rank },
      { label: "CBBD Adj O", description: "Adjusted points scored per 100 possessions", sortKey: "offense", width: "6.25rem", source: "cbbd", value: (t) => t.cbbdRatings?.offense?.toFixed(1) },
      { label: "CBBD Adj D", description: "Adjusted points allowed per 100 possessions", sortKey: "defense", width: "6.25rem", source: "cbbd", value: (t) => t.cbbdRatings?.defense?.toFixed(1) },
    ],
  },
  {
    id: "resume", label: "Résumé",
    columns: [
      { label: "WAB", description: "Wins Above Bubble rank", sortKey: "wab", width: "3.875rem", value: (t) =>
        t.ncaaSheet ? <span title={`${formatWab(t.ncaaSheet.wab)} Wins Above Bubble · ${ncaaReportLabel(t.ncaaSheet.asOf)}`}>#{t.ncaaSheet.wabRank}</span> : t.resumeMetrics.wab },
      { label: "KPI", sortKey: "kpi", width: "3.375rem", value: (t) => t.resumeMetrics.kpi },
    ],
  },
  {
    id: "quad", label: "Quad records",
    columns: ([1, 2, 3, 4] as const).map((q) => ({
      label: `Q${q}`,
      width: "3rem",
      value: (t) => formatQuadRecord(t.resumeMetrics[`q${q}Wins`], t.resumeMetrics[`q${q}Losses`]),
    })),
  },
];

const directoryViews = [
  ["profile", "Profile"], ["predictive", "Predictive"], ["resume", "Résumé"], ["quad", "Quads"], ["all", "All columns"],
] as const;

function directoryColumns(visibleGroups: typeof groups) {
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
  const mobile = useMobileLayout();
  const [mobileGroup, setMobileGroup] = useState("all");
  const groupId = mobile ? mobileGroup : "all";
  const visibleGroups = useMemo(() => {
    if (groupId === "all") return groups;
    return groups.flatMap(group => {
      if (group.id === groupId) return [group];
      if (group.id === "profile") return [{ ...group, label: "Team", columns: group.columns.slice(0, 1) }];
      return [];
    });
  }, [groupId]);
  const columns = useMemo(() => directoryColumns(visibleGroups), [visibleGroups]);
  const [sortKey, setSortKey] = useState<SortKey>("net");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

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
  }, [groupId]);

  function handleSort(nextKey: SortKey) {
    if (sortKey === nextKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(nextKey);
    setSortDirection(nextKey === "offense" ? "desc" : "asc");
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
        return numericSort(a.predictiveMetrics.bartTorvikRank, b.predictiveMetrics.bartTorvikRank);
      }

      if (sortKey === "offense") {
        return numericSort(a.cbbdRatings?.offense, b.cbbdRatings?.offense);
      }

      if (sortKey === "defense") {
        return numericSort(a.cbbdRatings?.defense, b.cbbdRatings?.defense);
      }

      if (sortKey === "wab") {
        return numericSort(a.resumeMetrics.wab, b.resumeMetrics.wab);
      }

      if (sortKey === "kpi") {
        return numericSort(a.resumeMetrics.kpi, b.resumeMetrics.kpi);
      }

      return direction * a.name.localeCompare(b.name);
    });

    return sorted;
  }, [query, sortDirection, sortKey, teams]);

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
        <label className="directory-metric-group">
          Metric group
          <select value={mobileGroup} onChange={event => setMobileGroup(event.target.value)}>
            {directoryViews.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <p className="directory-count" aria-live="polite"><strong>{filteredTeams.length}</strong>{query.trim() ? ` of ${teams.length}` : ""} teams</p>
      </div>

      <Table
        data-view={groupId}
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
              aria-label={`Open ${team.name} team sheet`}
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
