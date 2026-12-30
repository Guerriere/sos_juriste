"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, Globe, Lock, MapPin, Phone, Star } from "lucide-react";
import type { PublicProfessionalDetailDto } from "@sos/shared";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Skeleton,
  VerifiedBadge,
} from "@/components/ui";
import { apiClient, ApiClientError } from "@/lib/api";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import {
  AVAILABILITY_LABELS_FR,
  CONSULTATION_MODE_LABELS_FR,
  FR_MESSAGES,
  LOCALE_LABELS_FR,
  PROFESSION_LABELS_FR,
  formatDateDouala,
  formatFeeRange,
} from "@/messages/fr";

const HONORIFIC_PREFIXES = new Set(["me", "maître", "maitre", "dr", "pr"]);

function getInitials(displayName: string): string {
  const words = displayName
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !HONORIFIC_PREFIXES.has(w.toLowerCase()));
  const source = words.length > 0 ? words : displayName.trim().split(/\s+/);
  return source
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function ProfessionnelDetailClient({ slug }: { slug: string }) {
  const isOnline = useOnlineStatus();
  const [pro, setPro] = useState<PublicProfessionalDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isOnline) return;

    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setError(null);
      setNotFound(false);
    });

    apiClient
      .getProfessionalBySlug(slug, controller.signal)
      .then((res) => setPro(res))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (err instanceof ApiClientError) {
          if (err.status === 404 || err.code === "NOT_FOUND") {
            setNotFound(true);
          } else {
            setError(err.message);
          }
        } else {
          setError(FR_MESSAGES.errors.generic);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [slug, isOnline, reloadTick]);

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div>
        <Link
          href="/annuaire"
          className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-2 text-sm leading-5 font-semibold text-blue no-underline hover:bg-info-bg"
        >
          <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Retour à l’annuaire</span>
        </Link>
      </div>

      {!isOnline ? (
        <Alert
          variant="warn"
          title={FR_MESSAGES.errors.offlineTitle}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReloadTick((t) => t + 1)}
            >
              Réessayer
            </Button>
          }
        >
          {FR_MESSAGES.errors.offlineDescription}
        </Alert>
      ) : null}

      {isOnline && loading ? (
        <div className="space-y-4">
          <Skeleton variant="title" />
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>
      ) : notFound ? (
        <EmptyState
          title="Profil introuvable"
          description={FR_MESSAGES.errors.notFoundProfessional}
          action={
            <Link
              href="/annuaire"
              className="ui-transition inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-border-input bg-card px-4 py-2 text-base leading-6 font-semibold text-navy no-underline hover:bg-neutral-bg"
            >
              Revenir à l’annuaire
            </Link>
          }
        />
      ) : error ? (
        <Alert
          variant="danger"
          title="Impossible d’afficher ce profil"
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReloadTick((t) => t + 1)}
            >
              Réessayer
            </Button>
          }
        >
          {error}
        </Alert>
      ) : pro ? (
        <article className="space-y-6">
          <Card as="div" className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-4">
                <span
                  aria-hidden="true"
                  className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue text-base leading-6 font-bold text-card"
                >
                  {getInitials(pro.displayName)}
                </span>
                <div className="min-w-0 space-y-1">
                  <h1 className="type-page-title">{pro.displayName}</h1>
                  <p className="m-0 text-base leading-6 font-semibold text-muted">
                    {PROFESSION_LABELS_FR[pro.profession]}
                    {pro.barAssociation ? ` — ${pro.barAssociation}` : ""}
                    {pro.cabinetPublicName ? ` · ${pro.cabinetPublicName}` : ""}
                  </p>
                  <p className="m-0 text-sm leading-5 text-muted">
                    Langues :{" "}
                    {pro.languages.map((l) => LOCALE_LABELS_FR[l]).join(", ")}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center rounded-full bg-info-bg px-3 py-1 text-sm leading-5 font-semibold text-blue">
                {AVAILABILITY_LABELS_FR[pro.availabilityStatus]}
                {pro.availabilityUntil
                  ? ` (jusqu’au ${formatDateDouala(pro.availabilityUntil)})`
                  : ""}
              </span>
            </div>

            {pro.verifiedBadge.isVerified ? (
              <VerifiedBadge
                mode="inline"
                explanation={
                  pro.verifiedBadge.verificationScopeFr ??
                  FR_MESSAGES.glossary.verifiedBadge
                }
                checkedAt={
                  pro.verifiedBadge.verifiedAt
                    ? formatDateDouala(pro.verifiedBadge.verifiedAt)
                    : undefined
                }
              />
            ) : (
              <p className="m-0 text-sm leading-5 text-muted">
                Vérification manuelle non encore finalisée pour ce profil.
              </p>
            )}
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
            <div className="min-w-0 space-y-6">
              <Card as="section" className="space-y-3">
                <h2 className="type-section-title">Parcours et exercice</h2>

                <dl className="m-0 space-y-3 text-sm leading-5">
                  {pro.barAssociation ? (
                    <div>
                      <dt className="font-semibold text-navy">
                        Barreau / Ordre
                      </dt>
                      <dd className="m-0 text-text">{pro.barAssociation}</dd>
                      <dd className="m-0 text-muted">
                        {FR_MESSAGES.glossary.barreau}
                      </dd>
                    </div>
                  ) : null}

                  {pro.oathYear !== null ? (
                    <div>
                      <dt className="font-semibold text-navy">
                        Année de prestation de serment
                      </dt>
                      <dd className="m-0 text-text tabular-nums">
                        {pro.oathYear}
                      </dd>
                      <dd className="m-0 text-muted">
                        {FR_MESSAGES.glossary.oath}
                      </dd>
                    </div>
                  ) : null}

                  {pro.yearsExperience !== null ? (
                    <div>
                      <dt className="font-semibold text-navy">Expérience</dt>
                      <dd className="m-0 text-text tabular-nums">
                        {pro.yearsExperience}{" "}
                        {pro.yearsExperience > 1 ? "ans" : "an"}
                      </dd>
                    </div>
                  ) : null}

                  {pro.specialties.length > 0 ? (
                    <div>
                      <dt className="mb-1.5 font-semibold text-navy">
                        Spécialités
                      </dt>
                      <dd className="m-0 flex flex-wrap gap-2">
                        {pro.specialties.map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center rounded-full bg-info-bg px-3 py-1 text-sm leading-5 font-medium text-blue"
                          >
                            {s.nameFr}
                          </span>
                        ))}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              </Card>

              {pro.bioFr ? (
                <Card as="section" className="space-y-2">
                  <h2 className="type-section-title">Présentation</h2>
                  <p className="m-0 max-w-prose whitespace-pre-line text-base leading-6 text-text">
                    {pro.bioFr}
                  </p>
                </Card>
              ) : null}

              <Card as="section" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="type-section-title">Avis publiés</h2>
                  {pro.rating.hasReviews && pro.rating.reviewCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-sm leading-5 font-semibold text-navy tabular-nums">
                      <Star className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>
                        {pro.rating.average?.toFixed(1)} / 5 (
                        {pro.rating.reviewCount} avis)
                      </span>
                    </span>
                  ) : null}
                </div>

                {!pro.rating.hasReviews ||
                pro.rating.reviewCount === 0 ||
                pro.recentReviews.length === 0 ? (
                  <p className="m-0 text-sm leading-5 text-muted">
                    {FR_MESSAGES.reviews.none}
                  </p>
                ) : (
                  <ul className="m-0 list-none space-y-3 p-0">
                    {pro.recentReviews.map((review) => (
                      <li
                        key={review.id}
                        className="space-y-1 border-t border-border pt-3 first:border-t-0 first:pt-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-sm leading-5">
                          <span className="font-semibold text-navy">
                            {review.authorDisplayLabel}
                          </span>
                          <span className="text-muted tabular-nums">
                            {review.rating} / 5 ·{" "}
                            {formatDateDouala(review.createdAt)}
                          </span>
                        </div>
                        {review.comment ? (
                          <p className="m-0 text-sm leading-5 text-text">
                            {review.comment}
                          </p>
                        ) : null}
                        {review.professionalReply ? (
                          <p className="m-0 rounded-[var(--radius-control)] bg-surface p-3 text-sm leading-5 text-muted">
                            Réponse du professionnel :{" "}
                            {review.professionalReply}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <aside className="space-y-4 lg:sticky lg:top-20">
              <Card as="section" className="space-y-3">
                <h2 className="type-section-title">
                  Modalités et honoraires indicatifs
                </h2>

                <dl className="m-0 space-y-3 text-sm leading-5">
                  <div>
                    <dt className="font-semibold text-navy">
                      Honoraires indicatifs
                    </dt>
                    <dd className="m-0 font-semibold text-navy tabular-nums">
                      {formatFeeRange(
                        pro.indicativeFeeMinXaf,
                        pro.indicativeFeeMaxXaf,
                      )}
                    </dd>
                    {pro.indicativeFeeNote ? (
                      <dd className="m-0 text-text">{pro.indicativeFeeNote}</dd>
                    ) : null}
                    <dd className="m-0 text-muted">
                      {FR_MESSAGES.glossary.indicativeFees}
                    </dd>
                  </div>

                  {pro.cities.length > 0 ? (
                    <div>
                      <dt className="flex items-center gap-2 font-semibold text-navy">
                        <MapPin
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Villes d’intervention</span>
                      </dt>
                      <dd className="m-0 text-text">
                        {pro.cities.map((c) => c.nameFr).join(", ")}
                      </dd>
                    </div>
                  ) : null}

                  <div>
                    <dt className="flex items-center gap-2 font-semibold text-navy">
                      <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Modes de consultation</span>
                    </dt>
                    <dd className="m-0 text-text">
                      {pro.consultationModes
                        .map((m) => CONSULTATION_MODE_LABELS_FR[m])
                        .join(" · ")}
                    </dd>
                  </div>

                  <div>
                    <dt className="flex items-center gap-2 font-semibold text-navy">
                      <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Langues parlées</span>
                    </dt>
                    <dd className="m-0 text-text">
                      {pro.languages.map((l) => LOCALE_LABELS_FR[l]).join(", ")}
                    </dd>
                  </div>

                  <div>
                    <dt className="flex items-center gap-2 font-semibold text-navy">
                      <Calendar
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Nouvelles demandes</span>
                    </dt>
                    <dd className="m-0 text-text">
                      {pro.acceptingNewRequests
                        ? "Accepte actuellement de nouvelles demandes"
                        : "N’accepte pas de nouvelles demandes pour le moment"}
                    </dd>
                  </div>
                </dl>
              </Card>

              <Alert variant="info" title="Confidentialité des coordonnées">
                <span className="inline-flex items-start gap-2">
                  <Lock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    {pro.contactPolicyNoteFr ||
                      FR_MESSAGES.glossary.contactPrivacy}
                  </span>
                </span>
              </Alert>
            </aside>
          </div>
        </article>
      ) : null}
    </div>
  );
}
