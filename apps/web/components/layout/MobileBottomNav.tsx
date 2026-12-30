"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, Home, Search, User } from "lucide-react";
import { FR_MESSAGES } from "@/messages/fr";

const MOBILE_NAV_ITEMS = [
  { href: "/", label: FR_MESSAGES.nav.home, icon: Home, match: (p: string) => p === "/" },
  {
    href: "/annuaire",
    label: FR_MESSAGES.nav.directory,
    icon: Search,
    match: (p: string) => p.startsWith("/annuaire") || p.startsWith("/professionnels"),
  },
  {
    href: "/espace-pro",
    label: FR_MESSAGES.nav.proSpace,
    icon: Briefcase,
    match: (p: string) => p.startsWith("/espace-pro"),
  },
  {
    href: "/connexion",
    label: "Compte",
    icon: User,
    match: (p: string) => p.startsWith("/connexion"),
  },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigation mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card md:hidden"
    >
      <ul className="m-0 grid list-none grid-cols-4 p-0">
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={[
                  "ui-transition flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-sm leading-5 no-underline",
                  active
                    ? "bg-info-bg font-semibold text-blue"
                    : "text-muted hover:bg-neutral-bg hover:text-navy",
                ].join(" ")}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
