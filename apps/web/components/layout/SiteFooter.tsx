import Link from "next/link";
import { Lock } from "lucide-react";
import { FR_MESSAGES } from "@/messages/fr";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-card pb-20 md:pb-0">
      <div className="mx-auto w-full max-w-[1320px] space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-start">
          <div className="space-y-2">
            <p className="m-0 text-base leading-6 text-navy">
              <span className="font-bold">SOS</span>{" "}
              <span className="font-serif font-semibold">Juriste</span>
              <span className="text-muted">
                {" "}
                · {FR_MESSAGES.brand.cabinetPro} (VELLORA)
              </span>
            </p>
            <p className="m-0 max-w-md text-sm leading-5 text-muted">
              Annuaire public de professionnels du droit vérifiés manuellement
              au Cameroun et outil de gestion de cabinet.
            </p>
          </div>

          <nav
            aria-label="Liens de pied de page"
            className="flex flex-wrap items-center gap-2"
          >
            <Link
              href="/annuaire"
              className="ui-transition inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-navy no-underline hover:bg-neutral-bg"
            >
              {FR_MESSAGES.nav.directory}
            </Link>
            <Link
              href="/espace-pro"
              className="ui-transition inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-navy no-underline hover:bg-neutral-bg"
            >
              {FR_MESSAGES.nav.proSpace}
            </Link>
            <Link
              href="/connexion"
              className="ui-transition inline-flex min-h-11 items-center rounded-[var(--radius-control)] px-3 text-sm leading-5 font-semibold text-blue no-underline hover:bg-info-bg"
            >
              {FR_MESSAGES.nav.login}
            </Link>
          </nav>
        </div>

        <div className="flex items-start gap-2 border-t border-border pt-4 text-sm leading-5 text-muted">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-navy" aria-hidden="true" />
          <p className="m-0">
            Confidentialité : vos coordonnées restent protégées jusqu’à votre
            accord explicite. Aucune information affichée ne constitue un avis
            juridique.
          </p>
        </div>
      </div>
    </footer>
  );
}
