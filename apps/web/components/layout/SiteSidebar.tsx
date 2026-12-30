"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  Home,
  Lock,
  Search,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";
import { FR_MESSAGES } from "@/messages/fr";
import { BrandLogo } from "./BrandLogo";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
}

interface SidebarNavContentProps {
  isAuthenticated: boolean;
  isAdmin: boolean;
  onNavigate?: () => void;
}

export function SidebarNavContent({
  isAuthenticated,
  isAdmin,
  onNavigate,
}: SidebarNavContentProps) {
  const pathname = usePathname();

  const items: NavItem[] = [
    {
      href: "/",
      label: FR_MESSAGES.nav.home,
      icon: Home,
      match: (p) => p === "/",
    },
    {
      href: "/annuaire",
      label: FR_MESSAGES.nav.directory,
      icon: Search,
      match: (p) => p.startsWith("/annuaire") || p.startsWith("/professionnels"),
    },
    {
      href: "/espace-pro",
      label: FR_MESSAGES.nav.proSpace,
      icon: Briefcase,
      match: (p) => p.startsWith("/espace-pro"),
    },
    ...(isAdmin
      ? [
          {
            href: "/admin/kyc",
            label: FR_MESSAGES.nav.adminKyc,
            icon: ShieldCheck,
            match: (p: string) => p.startsWith("/admin/kyc"),
          },
        ]
      : []),
    {
      href: "/connexion",
      label: isAuthenticated ? FR_MESSAGES.nav.mySpace : FR_MESSAGES.nav.login,
      icon: User,
      match: (p) => p.startsWith("/connexion"),
    },
  ];

  return (
    <div className="flex h-full flex-col justify-between gap-6 p-4">
      <div className="space-y-6">
        <div className="px-1 pt-1">
          <BrandLogo darkSurface />
        </div>

        <nav aria-label="Menu principal" className="space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={[
                  "ui-transition flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-sm leading-5 font-semibold no-underline",
                  active
                    ? "bg-blue text-card"
                    : "text-card/85 hover:bg-card/10 hover:text-card",
                ].join(" ")}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="rounded-[var(--radius-card)] border border-card/15 bg-card/5 p-4 text-sm leading-5 text-card/85">
        <div className="mb-2 flex items-center gap-2 font-semibold text-card">
          <Lock className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
          <span>Confiance et secret</span>
        </div>
        <p className="m-0">
          Votre partenaire de confiance en matière de droit au Cameroun.
        </p>
      </div>
    </div>
  );
}

interface SiteSidebarProps {
  isAuthenticated: boolean;
  isAdmin: boolean;
}

export function SiteSidebar({ isAuthenticated, isAdmin }: SiteSidebarProps) {
  return (
    <aside
      aria-label="Barre latérale principale"
      className="on-navy hidden w-[248px] shrink-0 border-r border-card/10 bg-navy text-card lg:block"
    >
      <div className="sticky top-0 h-dvh overflow-y-auto">
        <SidebarNavContent
          isAuthenticated={isAuthenticated}
          isAdmin={isAdmin}
        />
      </div>
    </aside>
  );
}
