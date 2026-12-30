"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Menu, Search, User, X } from "lucide-react";
import type { AuthUser } from "@sos/shared";
import { FR_MESSAGES } from "@/messages/fr";
import { BrandLogo } from "./BrandLogo";
import { SidebarNavContent } from "./SiteSidebar";

interface TopBarProps {
  user: AuthUser | null;
  isAdmin: boolean;
  loggingOut: boolean;
  onLogout: () => void;
}

function getUserInitials(user: AuthUser): string {
  const first = user.firstName.trim()[0] ?? "";
  const last = user.lastName.trim()[0] ?? "";
  return `${first}${last}`.toUpperCase() || "U";
}

export function TopBar({
  user,
  isAdmin,
  loggingOut,
  onLogout,
}: TopBarProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const handleGlobalSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(
      trimmed ? `/annuaire?q=${encodeURIComponent(trimmed)}` : "/annuaire",
    );
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card">
        <div className="mx-auto flex h-16 w-full max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu de navigation"
              aria-expanded={mobileMenuOpen}
              className="ui-transition inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] border border-border bg-card text-navy hover:bg-neutral-bg"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <BrandLogo compact darkSurface={false} />
          </div>

          <form
            onSubmit={handleGlobalSearch}
            role="search"
            aria-label="Recherche globale dans l’annuaire"
            className="hidden max-w-md flex-1 items-center gap-2 sm:flex"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-5 w-5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher sur SOS Juriste..."
                aria-label="Rechercher sur SOS Juriste"
                className="ui-transition min-h-11 w-full rounded-[var(--radius-control)] border border-border-input bg-surface py-2 pr-3 pl-10 text-sm leading-5 text-text placeholder:text-muted focus:border-blue focus:bg-card"
              />
            </div>
            <button
              type="submit"
              className="ui-transition inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-border-input bg-card px-3 text-sm leading-5 font-semibold text-navy hover:bg-neutral-bg"
            >
              Rechercher
            </button>
          </form>

          <div className="flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  href={
                    user.roles.includes("PROFESSIONNEL")
                      ? "/espace-pro"
                      : "/connexion"
                  }
                  className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-border bg-surface px-3 text-sm leading-5 font-semibold text-navy no-underline hover:bg-neutral-bg"
                >
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-info-bg text-sm leading-5 font-bold text-blue">
                    {getUserInitials(user)}
                  </span>
                  <span className="hidden sm:inline">
                    {user.firstName} {user.lastName}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={onLogout}
                  disabled={loggingOut}
                  className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-border-input bg-card px-3 text-sm leading-5 font-semibold text-navy hover:bg-neutral-bg disabled:opacity-60"
                >
                  <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="hidden md:inline">
                    {FR_MESSAGES.nav.logout}
                  </span>
                </button>
              </div>
            ) : (
              <Link
                href="/connexion"
                className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-border-input bg-card px-3 text-sm leading-5 font-semibold text-navy no-underline hover:bg-neutral-bg"
              >
                <User className="h-5 w-5 shrink-0 text-blue" aria-hidden="true" />
                <span>Se connecter</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navigation"
        >
          <div
            className="fixed inset-0 bg-navy/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="on-navy relative z-10 flex h-full w-[264px] max-w-[85vw] flex-col bg-navy text-card shadow-[var(--shadow-floating)]">
            <div className="flex items-center justify-end border-b border-card/10 px-3 py-2">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fermer le menu de navigation"
                className="ui-transition inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-control)] text-card hover:bg-card/10"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <SidebarNavContent
                isAuthenticated={Boolean(user)}
                isAdmin={isAdmin}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
