"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ArrowLeftRight, ChartNoAxesCombined, Check, ChevronDown, GitFork, ListOrdered, UsersRound } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { CourtFloor } from "@/components/court-floor";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/teams", label: "Teams", icon: UsersRound },
  { href: "/compare", label: "Compare", icon: ArrowLeftRight },
  { href: "/bracket", label: "Bracket", icon: GitFork },
] as const;

const sections = [
  { label: "March Madness", href: "/teams" },
  { label: "Cooper History", href: "/cooper-history" },
  { label: "Courtside", href: "/courtside" },
  { label: "Graph creator", href: "/graph-creator" },
] as const;

const historyTabs = [
  { href: "/cooper-history", label: "Rankings", icon: ListOrdered },
  { href: "/cooper-history/explorer", label: "Team Explorer", icon: ChartNoAxesCombined },
] as const;

function HistoryNav({ pathname }: { pathname: string }) {
  const [lastView, setLastView] = useState<Record<string, string>>({});
  return (
    <nav aria-label="Cooper History" className="court-nav whitespace-nowrap max-[360px]:[&_a]:px-1 max-[360px]:[&_a]:text-[.72rem]">
      {historyTabs.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={lastView[href] ?? href} aria-current={pathname === href ? "page" : undefined}
          onNavigate={(event) => {
            if (pathname === href) {
              event.preventDefault();
              return;
            }
            const { pathname: path, search } = window.location;
            setLastView((views) => ({ ...views, [path]: path + search }));
          }}>
          <Icon aria-hidden="true" size={15} strokeWidth={1.9} />
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isHistory = pathname === "/cooper-history" || pathname.startsWith("/cooper-history/");
  const isCourtside = pathname === "/courtside";
  const isGraphCreator = pathname === "/graph-creator";
  const wide = isCourtside || pathname.startsWith("/compare") || pathname.startsWith("/bracket");
  const section = sections.find(({ href }) => pathname === href || pathname.startsWith(href + "/")) ?? sections[0];

  return (
    <div className="court-shell">
      <CourtFloor />
      <header className="court-header">
        <div className="court-header-inner">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" className="court-wordmark" aria-label={`${section.label}, switch section`}>
                <span aria-hidden="true" className="court-brand-mark"><span /></span>
                <span>{section.label}</span>
                <ChevronDown aria-hidden="true" size={16} />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content aria-label="App sections" className="court-section-menu" align="start" sideOffset={10}>
                {sections.map(({ href, label }) => (
                  <DropdownMenu.Item key={href} asChild>
                    <Link href={href} aria-current={section.href === href ? "true" : undefined}>
                      {label}
                      {section.href === href && <Check aria-hidden="true" size={16} />}
                    </Link>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          {isHistory ? <HistoryNav pathname={pathname} /> : !isCourtside && !isGraphCreator && (
            <nav aria-label="Main navigation" className="court-nav">
              {navItems.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined}>
                  <Icon aria-hidden="true" size={15} strokeWidth={1.9} />
                  {label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>
      <main className={cn("court-main", wide && "court-main-wide")}>{children}</main>
    </div>
  );
}
