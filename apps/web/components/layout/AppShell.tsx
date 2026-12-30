"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AuthUser } from "@sos/shared";
import {
  apiClient,
  getApiErrorMessage,
  isAbortError,
} from "@/lib/api";
import { Alert, Button } from "@/components/ui";
import { FR_MESSAGES } from "@/messages/fr";
import { MobileBottomNav } from "./MobileBottomNav";
import { SiteFooter } from "./SiteFooter";
import { SiteSidebar } from "./SiteSidebar";
import { TopBar } from "./TopBar";

type AuthError = {
  kind: "check" | "logout";
  message: string;
};

export function AppShell({ children }: { children: ReactNode }) {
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
    <div className="flex min-h-full flex-1 bg-surface text-text">
      <SiteSidebar isAuthenticated={Boolean(user)} isAdmin={isAdmin} />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          user={user}
          isAdmin={isAdmin}
          loggingOut={loggingOut}
          onLogout={handleLogout}
        />
        <main className="flex-1">
          {authError ? (
            <div className="mx-auto w-full max-w-[1360px] px-4 pt-4 sm:px-6 lg:px-10">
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
                      authError.kind === "check"
                        ? retrySessionCheck
                        : handleLogout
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
          {children}
        </main>
        <SiteFooter />
      </div>

      <MobileBottomNav />
    </div>
  );
}
