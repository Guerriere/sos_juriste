"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Lock,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
} from "lucide-react";
import {
  type ConsultationMode,
  type DirectorySortOption,
  type Locale,
  type PaginatedResponse,
  type ProfessionType,
  type PublicDirectoryQueryInput,
  type PublicProfessionalCardDto,
  type PublicReferentialsDto,
} from "@sos/shared";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  SelectField,
  Skeleton,
  TextField,
  VerifiedBadge,
} from "@/components/ui";
import { apiClient, ApiClientError } from "@/lib/api";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import {
  AVAILABILITY_LABELS_FR,
  CONSULTATION_MODE_LABELS_FR,
  DIRECTORY_SORT_LABELS_FR,
  FR_MESSAGES,
  LOCALE_LABELS_FR,
  PROFESSION_LABELS_FR,
  formatFeeRange,
} from "@/messages/fr";

const PROFESSION_OPTIONS = (
  Object.keys(PROFESSION_LABELS_FR) as ProfessionType[]
).map((value) => ({ value, label: PROFESSION_LABELS_FR[value] }));

const LANGUAGE_OPTIONS = (Object.keys(LOCALE_LABELS_FR) as Locale[]).map(
  (value) => ({ value, label: LOCALE_LABELS_FR[value] }),
);

const MODE_OPTIONS = (
  Object.keys(CONSULTATION_MODE_LABELS_FR) as ConsultationMode[]
).map((value) => ({ value, label: CONSULTATION_MODE_LABELS_FR[value] }));

const SORT_OPTIONS = (
  Object.keys(DIRECTORY_SORT_LABELS_FR) as DirectorySortOption[]
).map((value) => ({ value, label: DIRECTORY_SORT_LABELS_FR[value] }));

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

function parseQueryFromParams(
  params: URLSearchParams,
): Partial<PublicDirectoryQueryInput> {
  const pageRaw = Number(params.get("page") || "1");
  return {
    q: params.get("q") || undefined,
    profession: (params.get("profession") as ProfessionType) || undefined,
    specialtySlug: params.get("specialtySlug") || undefined,
    cityCode: params.get("cityCode") || undefined,
    language: (params.get("language") as Locale) || undefined,
    mode: (params.get("mode") as ConsultationMode) || undefined,
    verifiedOnly: params.get("verifiedOnly") === "true" ? true : undefined,
    acceptingOnly: params.get("acceptingOnly") === "true" ? true : undefined,
    sort: (params.get("sort") as DirectorySortOption) || "VERIFIED_FIRST",
    page: Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1,
    pageSize: 12,
  };
}

export function AnnuaireClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnline = useOnlineStatus();

  const currentQuery = useMemo(
    () => parseQueryFromParams(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  const secondaryFilterCount = useMemo(() => {
    let count = 0;
    if (currentQuery.specialtySlug) count += 1;
    if (currentQuery.cityCode) count += 1;
    if (currentQuery.language) count += 1;
    if (currentQuery.mode) count += 1;
    if (currentQuery.verifiedOnly) count += 1;
    if (currentQuery.acceptingOnly) count += 1;
    return count;
  }, [currentQuery]);

  const [filtersOpen, setFiltersOpen] = useState(secondaryFilterCount > 0);
  const [searchInput, setSearchInput] = useState(currentQuery.q ?? "");
  const [referentials, setReferentials] =
    useState<PublicReferentialsDto | null>(null);
  const [data, setData] =
    useState<PaginatedResponse<PublicProfessionalCardDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .getReferentials(controller.signal)
      .then((res) => setReferentials(res))
      .catch(() => {
        // Les filtres de base restent utilisables même si les référentiels échouent.
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!isOnline) return;

    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setError(null);
    });

    apiClient
      .searchProfessionals(currentQuery, controller.signal)
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (err instanceof ApiClientError) {
          setError(err.message);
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
  }, [currentQuery, isOnline, reloadTick]);

  const updateUrlParams = useCallback(
    (updates: Record<string, string | undefined>, resetPage = true) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [key, val] of Object.entries(updates)) {
        if (val === undefined || val === "") {
          next.delete(key);
        } else {
          next.set(key, val);
        }
      }
      if (resetPage) {
        next.delete("page");
      }
      const qs = next.toString();
      router.replace(`/annuaire${qs ? `?${qs}` : ""}`, { scroll: false });
    },
    [router, searchParams],
  );

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    updateUrlParams({ q: searchInput.trim() || undefined }, true);
  };

  const resetAllFilters = () => {
    setSearchInput("");
    router.replace("/annuaire", { scroll: false });
  };

  const cityOptions = useMemo(
    () =>
      (referentials?.cities ?? []).map((city) => ({
        value: city.code,
        label: city.nameFr,
      })),
    [referentials],
  );

  const specialtyOptions = useMemo(
    () =>
      (referentials?.specialties ?? []).map((spec) => ({
        value: spec.slug,
        label: spec.nameFr,
      })),
    [referentials],
  );

  const hasActiveFilters = Boolean(
    currentQuery.q ||
      currentQuery.profession ||
      currentQuery.specialtySlug ||
      currentQuery.cityCode ||
      currentQuery.language ||
      currentQuery.mode ||
      currentQuery.verifiedOnly ||
      currentQuery.acceptingOnly,
  );

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="space-y-2">
        <h1 className="type-page-title">
          Annuaire des professionnels du droit
        </h1>
        <p className="m-0 max-w-2xl text-base leading-6 text-muted">
          Recherche gratuite et sans engagement.{" "}
          {FR_MESSAGES.glossary.verifiedBadge}
        </p>
      </header>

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

      {/* Carte de recherche en haut */}
      <Card as="section" ariaLabel="Recherche et filtres de l’annuaire" className="space-y-4 p-5">
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_14rem_auto_auto] md:items-end"
        >
          <TextField
            label="Rechercher par nom, barreau ou mot-clé"
            placeholder="Ex. droit de la famille, Douala, Yaoundé..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            optional
          />

          <SelectField
            label="Profession"
            placeholderOption="Toutes les professions"
            options={PROFESSION_OPTIONS}
            value={currentQuery.profession ?? ""}
            onChange={(e) =>
              updateUrlParams({ profession: e.target.value || undefined })
            }
            optional
          />

          <Button
            type="submit"
            variant="primary"
            icon={Search}
            className="w-full md:w-auto"
          >
            Rechercher
          </Button>

          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="annuaire-secondary-filters"
            onClick={() => setFiltersOpen((open) => !open)}
            className="ui-transition inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border-input bg-card px-3 text-sm leading-5 font-semibold text-navy hover:bg-neutral-bg md:w-auto"
          >
            <SlidersHorizontal
              className="h-5 w-5 shrink-0"
              aria-hidden="true"
            />
            <span>Affiner les filtres</span>
            {secondaryFilterCount > 0 ? (
              <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-info-bg px-2 py-0.5 text-sm leading-5 font-bold text-blue tabular-nums">
                {secondaryFilterCount}
              </span>
            ) : null}
            {filtersOpen ? (
              <ChevronUp className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
          </button>
        </form>

        {filtersOpen ? (
          <div
            id="annuaire-secondary-filters"
            className="space-y-4 border-t border-border pt-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SelectField
                label="Spécialité"
                placeholderOption="Toutes les spécialités"
                options={specialtyOptions}
                value={currentQuery.specialtySlug ?? ""}
                onChange={(e) =>
                  updateUrlParams({
                    specialtySlug: e.target.value || undefined,
                  })
                }
                optional
              />

              <SelectField
                label="Ville"
                placeholderOption="Toutes les villes"
                options={cityOptions}
                value={currentQuery.cityCode ?? ""}
                onChange={(e) =>
                  updateUrlParams({ cityCode: e.target.value || undefined })
                }
                optional
              />

              <SelectField
                label="Langue"
                placeholderOption="Toutes les langues"
                options={LANGUAGE_OPTIONS}
                value={currentQuery.language ?? ""}
                onChange={(e) =>
                  updateUrlParams({ language: e.target.value || undefined })
                }
                optional
              />

              <SelectField
                label="Mode de consultation"
                placeholderOption="Tous les modes"
                options={MODE_OPTIONS}
                value={currentQuery.mode ?? ""}
                onChange={(e) =>
                  updateUrlParams({ mode: e.target.value || undefined })
                }
                optional
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm leading-5 font-medium text-text">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-blue"
                    checked={Boolean(currentQuery.verifiedOnly)}
                    onChange={(e) =>
                      updateUrlParams({
                        verifiedOnly: e.target.checked ? "true" : undefined,
                      })
                    }
                  />
                  <span>Profils vérifiés uniquement</span>
                </label>

                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm leading-5 font-medium text-text">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-blue"
                    checked={Boolean(currentQuery.acceptingOnly)}
                    onChange={(e) =>
                      updateUrlParams({
                        acceptingOnly: e.target.checked ? "true" : undefined,
                      })
                    }
                  />
                  <span>Accepte de nouvelles demandes</span>
                </label>
              </div>

              {hasActiveFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={RotateCcw}
                  onClick={resetAllFilters}
                >
                  Réinitialiser les filtres
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>

      {error ? (
        <Alert
          variant="danger"
          title="Impossible de charger l’annuaire"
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
      ) : null}

      {isOnline && loading ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <Skeleton variant="card" />
          <Skeleton variant="card" />
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>
      ) : data && data.items.length === 0 ? (
        <EmptyState
          title="Aucun professionnel trouvé"
          description="Aucun professionnel ne correspond à vos critères actuels. Élargissez votre recherche ou réinitialisez les filtres."
          action={
            hasActiveFilters ? (
              <Button
                variant="secondary"
                icon={RotateCcw}
                onClick={resetAllFilters}
              >
                Réinitialiser les filtres
              </Button>
            ) : undefined
          }
        />
      ) : data ? (
        <section aria-label="Résultats de l’annuaire" className="space-y-5">
          {/* Barre de résultats + Trier par */}
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <p className="m-0 text-sm leading-5 font-semibold text-navy tabular-nums">
              {data.pagination.totalItems}{" "}
              {data.pagination.totalItems > 1
                ? "professionnels trouvés"
                : "professionnel trouvé"}
            </p>

            <div className="w-full sm:w-64">
              <SelectField
                label="Trier par"
                options={SORT_OPTIONS}
                value={currentQuery.sort ?? "VERIFIED_FIRST"}
                onChange={(e) =>
                  updateUrlParams({
                    sort: e.target.value || "VERIFIED_FIRST",
                  })
                }
                required
              />
            </div>
          </div>

          {/* Grille 2 colonnes de cartes pro */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {data.items.map((pro) => (
              <Card
                key={pro.id}
                href={`/professionnels/${pro.slug}`}
                className="flex flex-col justify-between gap-4 p-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue text-sm leading-5 font-bold text-card"
                      >
                        {getInitials(pro.displayName)}
                      </span>
                      <div className="min-w-0">
                        <h2 className="type-card-title">{pro.displayName}</h2>
                        <p className="m-0 text-sm leading-5 font-medium text-muted">
                          {PROFESSION_LABELS_FR[pro.profession]}
                          {pro.barAssociation ? ` — ${pro.barAssociation}` : ""}
                        </p>
                      </div>
                    </div>

                    {pro.verifiedBadge.isVerified ? (
                      <VerifiedBadge
                        mode="compact"
                        explanation={
                          pro.verifiedBadge.verificationScopeFr ?? undefined
                        }
                      />
                    ) : null}
                  </div>

                  {pro.cities.length > 0 ? (
                    <p className="m-0 flex items-center gap-2 text-sm leading-5 text-text">
                      <MapPin
                        className="h-5 w-5 shrink-0 text-muted"
                        aria-hidden="true"
                      />
                      <span>{pro.cities.map((c) => c.nameFr).join(", ")}</span>
                    </p>
                  ) : null}

                  {pro.specialties.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {pro.specialties.map((s) => (
                        <span
                          key={s.id}
                          className="inline-flex items-center rounded-full bg-info-bg px-3 py-1 text-sm leading-5 font-medium text-blue"
                        >
                          {s.nameFr}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2 border-t border-border pt-3 text-sm leading-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-navy tabular-nums">
                      {formatFeeRange(
                        pro.indicativeFeeMinXaf,
                        pro.indicativeFeeMaxXaf,
                      )}
                    </span>
                    <span className="text-muted">
                      {AVAILABILITY_LABELS_FR[pro.availabilityStatus]}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Star className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {pro.rating.hasReviews && pro.rating.reviewCount > 0 ? (
                        <span className="tabular-nums">
                          {pro.rating.average?.toFixed(1)} / 5 (
                          {pro.rating.reviewCount} avis)
                        </span>
                      ) : (
                        <span>{FR_MESSAGES.reviews.none}</span>
                      )}
                    </span>

                    <span className="inline-flex items-center gap-1 font-semibold text-blue">
                      <span>Voir la fiche</span>
                      <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {data.pagination.totalPages > 1 ? (
            <nav
              aria-label="Pagination de l’annuaire"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
            >
              <Button
                variant="secondary"
                size="sm"
                icon={ChevronLeft}
                disabled={!data.pagination.hasPreviousPage}
                onClick={() =>
                  updateUrlParams(
                    { page: String(data.pagination.page - 1) },
                    false,
                  )
                }
              >
                Page précédente
              </Button>

              <span className="text-sm leading-5 text-muted tabular-nums">
                Page {data.pagination.page} sur {data.pagination.totalPages}
              </span>

              <Button
                variant="secondary"
                size="sm"
                icon={ChevronRight}
                iconPosition="right"
                disabled={!data.pagination.hasNextPage}
                onClick={() =>
                  updateUrlParams(
                    { page: String(data.pagination.page + 1) },
                    false,
                  )
                }
              >
                Page suivante
              </Button>
            </nav>
          ) : null}
        </section>
      ) : null}

      {/* Carte marine d'orientation / aide */}
      <aside className="on-navy flex flex-col justify-between gap-4 rounded-[var(--radius-card)] bg-navy p-6 text-card shadow-[var(--shadow-card)] sm:flex-row sm:items-center">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-sm leading-5 font-semibold text-gold">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Orientation et confidentialité</span>
          </div>
          <p className="m-0 max-w-2xl text-sm leading-6 text-card/85">
            {FR_MESSAGES.glossary.contactPrivacy}
          </p>
        </div>

        <Link
          href="/connexion"
          className="ui-transition inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-control)] bg-card px-4 py-2 text-sm leading-5 font-semibold text-navy no-underline hover:bg-surface"
        >
          <span>Accéder à mon espace</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </aside>
    </div>
  );
}
