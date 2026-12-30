"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Search, ShieldCheck, User } from "lucide-react";
import type { AuthUser } from "@sos/shared";
import {
  apiClient,
  getApiErrorMessage,
  isAbortError,
} from "@/lib/api";
import { FR_MESSAGES } from "@/messages/fr";
import { Alert, Button } from "@/components/ui";

type AuthError = {
  kind: "check" | "logout";
  message: string;
};

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [authError, setAuthError] = useState<AuthError | null>(null);
  const [authRetryKey, setAuthRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .getMe(controller.signal)
      .then((res) => {
        setUser(res.user);
        setAuthError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) return;
        setUser(null);
        setAuthError({ kind: "check", message: getApiErrorMessage(error) });
      });

    return () => controller.abort();
  }, [pathname, authRetryKey]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setAuthError(null);
    try {
      await apiClient.logout();
      setUser(null);
      setAuthError(null);
      router.push("/");
      router.refresh();
    } catch (error: unknown) {
      setAuthError({ kind: "logout", message: getApiErrorMessage(error) });
    } finally {
      setLoggingOut(false);
    }
  };

  const retrySessionCheck = () => setAuthRetryKey((key) => key + 1);
  const isAdmin = user?.roles.includes("ADMIN_SOS") ?? false;

  return (
    <header className="on-navy border-b border-border bg-navy text-card">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-10">
        <Link
          href="/"
          className="ui-transition inline-flex min-h-11 items-center gap-2.5 rounded-[var(--radius-control)] px-2 text-lg leading-7 text-card no-underline hover:opacity-90"
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-card text-navy">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 3L4 6.5V12C4 16.8 7.4 20.4 12 21.5C16.6 20.4 20 16.8 20 12V6.5L12 3Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M9 12H15M12 9V15"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span>
            <span className="font-bold">SOS</span>{" "}
            <span className="font-serif font-semibold">Juriste</span>
          </span>
        </Link>

        <nav
          aria-label="Navigation principale"
          className="flex flex-wrap items-center gap-2"
        >
          <Link
            href="/annuaire"
            aria-current={pathname.startsWith("/annuaire") ? "page" : undefined}
            className={[
              "ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold no-underline",
              pathname.startsWith("/annuaire")
                ? "bg-card text-navy"
                : "text-card hover:bg-card/10",
            ].join(" ")}
          >
            <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{FR_MESSAGES.nav.directory}</span>
          </Link>

          <Link
            href="/espace-pro"
            aria-current={pathname.startsWith("/espace-pro") ? "page" : undefined}
            className={[
              "ui-transition hidden min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold no-underline sm:inline-flex",
              pathname.startsWith("/espace-pro")
                ? "bg-card text-navy"
                : "text-card hover:bg-card/10",
            ].join(" ")}
          >
            <span>{FR_MESSAGES.nav.proSpace}</span>
          </Link>

          {isAdmin ? (
            <Link
              href="/admin/kyc"
              aria-current={pathname.startsWith("/admin/kyc") ? "page" : undefined}
              className={[
                "ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold no-underline",
                pathname.startsWith("/admin/kyc")
                  ? "bg-card text-navy"
                  : "text-card hover:bg-card/10",
              ].join(" ")}
            >
              <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{FR_MESSAGES.nav.adminKyc}</span>
            </Link>
          ) : null}

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href={
                  user.roles.includes("PROFESSIONNEL")
                    ? "/espace-pro"
                    : "/annuaire"
                }
                className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-card/30 px-3 text-sm leading-5 font-semibold text-card no-underline hover:bg-card/10"
              >
                <User className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{FR_MESSAGES.nav.mySpace}</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-card hover:bg-card/10 disabled:opacity-60"
              >
                <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">{FR_MESSAGES.nav.logout}</span>
              </button>
            </div>
          ) : (
            <Link
              href="/connexion"
              aria-current={pathname.startsWith("/connexion") ? "page" : undefined}
              className={[
                "ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-card/40 px-3 text-sm leading-5 font-semibold no-underline",
                pathname.startsWith("/connexion")
                  ? "bg-card text-navy"
                  : "text-card hover:bg-card/10",
              ].join(" ")}
            >
              <User className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{FR_MESSAGES.nav.login}</span>
            </Link>
          )}
        </nav>
      </div>
      {authError ? (
        <div className="mx-auto w-full max-w-[1360px] px-4 pb-4 sm:px-6 lg:px-10">
          <Alert
            variant="danger"
            title={
              authError.kind === "check"
                ? FR_MESSAGES.errors.sessionCheckTitle
                : FR_MESSAGES.errors.logoutFailedTitle
            }
            action={
              <Button
                variant="secondary"
                onClick={
                  authError.kind === "check" ? retrySessionCheck : handleLogout
                }
              >
                {authError.kind === "check"
                  ? FR_MESSAGES.actions.retry
                  : FR_MESSAGES.actions.retryLogout}
              </Button>
            }
          >
            {authError.message}
          </Alert>
        </div>
      ) : null}
    </header>
  );
}
