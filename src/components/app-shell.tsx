"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, GitFork, UsersRound } from "lucide-react";
import { CourtFloor } from "@/components/court-floor";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/teams", label: "Teams", icon: UsersRound },
  { href: "/compare", label: "Compare", icon: ArrowLeftRight },
  { href: "/bracket", label: "Bracket", icon: GitFork },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const wide = pathname.startsWith("/compare") || pathname.startsWith("/bracket");

  return (
    <div className="court-shell">
      <CourtFloor />
      <header className="court-header">
        <div className="court-header-inner">
          <Link href="/teams" className="court-wordmark" aria-label="March Madness team directory">
            <span aria-hidden="true" className="court-brand-mark"><span /></span>
            <span>March Madness</span>
          </Link>
          <nav aria-label="Main navigation" className="court-nav">
            {navItems.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined}>
                <Icon aria-hidden="true" size={15} strokeWidth={1.9} />
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className={cn("court-main", wide && "court-main-wide")}>{children}</main>
    </div>
  );
}
