"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, Check, ChevronDown, GitFork, UsersRound } from "lucide-react";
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
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const wide = pathname.startsWith("/compare") || pathname.startsWith("/bracket");
  const isHistory = pathname === "/cooper-history";
  const section = isHistory ? sections[1] : sections[0];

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
          {!isHistory && (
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
