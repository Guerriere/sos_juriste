"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Lock, RefreshCw, Send, Trash2 } from "lucide-react";
import {
  CreateUnavailabilitySchema,
  UpdateProProfileSchema,
  type AvailabilityStatus,
  type KycDocumentType,
  type Locale,
  type PublicReferentialsDto,
} from "@sos/shared";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  FileUpload,
  SelectField,
  Skeleton,
  StatusBadge,
  TextAreaField,
  TextField,
  Toast,
  VerifiedBadge,
  type FileUploadStatus,
} from "@/components/ui";
import {
  apiClient,
  ApiClientError,
  type ProKycDossierDto,
  type ProProfilePrivateDto,
} from "@/lib/api";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import {
  AVAILABILITY_LABELS_FR,
  FR_MESSAGES,
  KYC_DOC_TYPE_LABELS_FR,
  LOCALE_LABELS_FR,
  PROFESSION_LABELS_FR,
  formatDateDouala,
  getKycStatusLabel,
} from "@/messages/fr";

const AVAILABILITY_OPTIONS = (
  Object.keys(AVAILABILITY_LABELS_FR) as AvailabilityStatus[]
).map((value) => ({ value, label: AVAILABILITY_LABELS_FR[value] }));

const KYC_DOC_OPTIONS = (
  Object.keys(KYC_DOC_TYPE_LABELS_FR) as KycDocumentType[]
).map((value) => ({ value, label: KYC_DOC_TYPE_LABELS_FR[value] }));

function toDateInputValue(iso: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export function EspaceProClient() {
  const isOnline = useOnlineStatus();

  const [loading, setLoading] = useState(true);
  const [authState, setAuthState] = useState<"ok" | "unauth" | "forbidden">(
    "ok",
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [referentials, setReferentials] =
    useState<PublicReferentialsDto | null>(null);
  const [profile, setProfile] = useState<ProProfilePrivateDto | null>(null);
  const [kyc, setKyc] = useState<ProKycDossierDto | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Formulaire profil
  const [displayName, setDisplayName] = useState("");
  const [barAssociation, setBarAssociation] = useState("");
  const [barNumber, setBarNumber] = useState("");
  const [oathDate, setOathDate] = useState("");
  const [yearsExperience, setYearsExperience] = useState("");
  const [bioFr, setBioFr] = useState("");
  const [languages, setLanguages] = useState<Locale[]>(["FR"]);
  const [consultationModes, setConsultationModes] = useState<
    Array<"IN_PERSON" | "PHONE">
  >(["IN_PERSON"]);
  const [feeMin, setFeeMin] = useState("");
  const [feeMax, setFeeMax] = useState("");
  const [feeNote, setFeeNote] = useState("");
  const [availabilityStatus, setAvailabilityStatus] =
    useState<AvailabilityStatus>("AVAILABLE");
  const [acceptingNewRequests, setAcceptingNewRequests] = useState(true);
  const [isPubliclyListed, setIsPubliclyListed] = useState(false);
  const [specialtyIds, setSpecialtyIds] = useState<string[]>([]);
  const [cityIds, setCityIds] = useState<string[]>([]);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileConflict, setProfileConflict] = useState(false);

  // Indisponibilités
  const [unavailStart, setUnavailStart] = useState("");
  const [unavailEnd, setUnavailEnd] = useState("");
  const [unavailReason, setUnavailReason] = useState("");
  const [savingUnavail, setSavingUnavail] = useState(false);
  const [unavailError, setUnavailError] = useState<string | null>(null);

  // KYC
  const [docType, setDocType] = useState<KycDocumentType>("IDENTITY_CARD");
  const [uploadStatus, setUploadStatus] = useState<FileUploadStatus>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadFileName, setUploadFileName] = useState<string | undefined>();
  const [uploadError, setUploadError] = useState<string | undefined>();
  const [lastSelectedFile, setLastSelectedFile] = useState<File | null>(null);
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const [kycError, setKycError] = useState<string | null>(null);

  // Toast succès
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const hydrateProfileForm = useCallback((p: ProProfilePrivateDto) => {
    setDisplayName(p.displayName);
    setBarAssociation(p.barAssociation ?? "");
    setBarNumber(p.barNumber ?? "");
    setOathDate(toDateInputValue(p.oathDate));
    setYearsExperience(
      p.yearsExperience !== null ? String(p.yearsExperience) : "",
    );
    setBioFr(p.bioFr ?? "");
    setLanguages(p.languages.length > 0 ? p.languages : ["FR"]);
    const editableModes = p.consultationModes.filter(
      (m): m is "IN_PERSON" | "PHONE" => m === "IN_PERSON" || m === "PHONE",
    );
    setConsultationModes(
      editableModes.length > 0 ? editableModes : ["IN_PERSON"],
    );
    setFeeMin(
      p.indicativeFeeMinXaf !== null ? String(p.indicativeFeeMinXaf) : "",
    );
    setFeeMax(
      p.indicativeFeeMaxXaf !== null ? String(p.indicativeFeeMaxXaf) : "",
    );
    setFeeNote(p.indicativeFeeNote ?? "");
    setAvailabilityStatus(p.availabilityStatus);
    setAcceptingNewRequests(p.acceptingNewRequests);
    setIsPubliclyListed(p.isPubliclyListed);
    setSpecialtyIds(p.specialties.map((s) => s.id));
    setCityIds(p.cities.map((c) => c.id));
  }, []);

  useEffect(() => {
    if (!isOnline) return;

    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setLoadError(null);
      setAuthState("ok");
      setProfileConflict(false);
    });

    Promise.all([
      apiClient.getProProfile(controller.signal),
      apiClient.getProKyc(controller.signal),
      apiClient.getReferentials(controller.signal).catch(() => null),
    ])
      .then(([proRes, kycRes, refRes]) => {
        setProfile(proRes);
        hydrateProfileForm(proRes);
        setKyc(kycRes);
        if (refRes) setReferentials(refRes);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (err instanceof ApiClientError) {
          if (err.status === 401) {
            setAuthState("unauth");
            return;
          }
          if (err.status === 403) {
            setAuthState("forbidden");
            return;
          }
          setLoadError(err.message);
        } else {
          setLoadError(FR_MESSAGES.errors.generic);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [hydrateProfileForm, isOnline, reloadTick]);

  const toggleLanguage = (loc: Locale) => {
    setLanguages((prev) =>
      prev.includes(loc)
        ? prev.length > 1
          ? prev.filter((item) => item !== loc)
          : prev
        : [...prev, loc],
    );
  };

  const toggleMode = (mode: "IN_PERSON" | "PHONE") => {
    setConsultationModes((prev) =>
      prev.includes(mode)
        ? prev.length > 1
          ? prev.filter((item) => item !== mode)
          : prev
        : [...prev, mode],
    );
  };

  const toggleSelection = (
    id: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    setter((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : prev.length < 10
          ? [...prev, id]
          : prev,
    );
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!profile) return;

    setProfileError(null);
    setProfileConflict(false);

    const parsed = UpdateProProfileSchema.safeParse({
      displayName,
      barAssociation: barAssociation.trim() || null,
      barNumber: barNumber.trim() || null,
      oathDate: oathDate
        ? new Date(`${oathDate}T00:00:00.000Z`).toISOString()
        : null,
      yearsExperience: yearsExperience.trim()
        ? Number(yearsExperience)
        : null,
      bioFr: bioFr.trim() || null,
      languages,
      consultationModes,
      indicativeFeeMinXaf: feeMin.trim() ? Number(feeMin) : null,
      indicativeFeeMaxXaf: feeMax.trim() ? Number(feeMax) : null,
      indicativeFeeNote: feeNote.trim() || null,
      availabilityStatus,
      acceptingNewRequests,
      isPubliclyListed,
      specialtyIds,
      cityIds,
      version: profile.version,
    });

    if (!parsed.success) {
      setProfileError(
        parsed.error.issues[0]?.message ?? FR_MESSAGES.errors.generic,
      );
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await apiClient.updateProProfile(parsed.data);
      setProfile(updated);
      hydrateProfileForm(updated);
      setToastMessage("Votre profil professionnel a été enregistré.");
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409 || err.code === "OPTIMISTIC_LOCK_CONFLICT") {
          setProfileConflict(true);
        }
        setProfileError(err.message);
      } else {
        setProfileError(FR_MESSAGES.errors.generic);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddUnavailability = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setUnavailError(null);

    const parsed = CreateUnavailabilitySchema.safeParse({
      startsAt: unavailStart
        ? new Date(`${unavailStart}T00:00:00.000Z`).toISOString()
        : "",
      endsAt: unavailEnd
        ? new Date(`${unavailEnd}T23:59:59.000Z`).toISOString()
        : "",
      reasonPublic: unavailReason.trim() || null,
    });

    if (!parsed.success) {
      setUnavailError(
        parsed.error.issues[0]?.message ?? FR_MESSAGES.errors.generic,
      );
      return;
    }

    setSavingUnavail(true);
    try {
      const created = await apiClient.createUnavailability(parsed.data);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              unavailabilities: [...prev.unavailabilities, created],
            }
          : prev,
      );
      setUnavailStart("");
      setUnavailEnd("");
      setUnavailReason("");
      setToastMessage("Période d’indisponibilité ajoutée.");
    } catch (err) {
      setUnavailError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    } finally {
      setSavingUnavail(false);
    }
  };

  const handleDeleteUnavailability = async (id: string) => {
    setUnavailError(null);
    try {
      await apiClient.deleteUnavailability(id);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              unavailabilities: prev.unavailabilities.filter(
                (item) => item.id !== id,
              ),
            }
          : prev,
      );
      setToastMessage("Période d’indisponibilité supprimée.");
    } catch (err) {
      setUnavailError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    }
  };

  const handleUploadFile = async (file: File) => {
    setLastSelectedFile(file);
    setUploadFileName(file.name);
    setUploadError(undefined);
    setUploadStatus("uploading");
    setUploadProgress(0);

    try {
      const uploaded = await apiClient.uploadKycDocument(
        docType,
        file,
        (percent) => setUploadProgress(percent),
      );
      setUploadStatus("success");
      setKyc((prev) =>
        prev ? { ...prev, documents: [uploaded, ...prev.documents] } : prev,
      );
      setToastMessage("Justificatif envoyé pour vérification.");
    } catch (err) {
      setUploadStatus("error");
      setUploadError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    }
  };

  const handleSubmitKyc = async () => {
    setKycError(null);
    setSubmittingKyc(true);
    try {
      const updated = await apiClient.submitKyc();
      setKyc(updated);
      setToastMessage("Votre dossier a été soumis pour vérification manuelle.");
    } catch (err) {
      setKycError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    } finally {
      setSubmittingKyc(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <Card as="section" className="space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="type-page-title">Mon espace professionnel</h1>
            {profile ? (
              <p className="m-0 text-base leading-6 text-muted">
                {profile.displayName} · {PROFESSION_LABELS_FR[profile.profession]}
              </p>
            ) : (
              <p className="m-0 text-sm leading-5 text-muted">
                Gérez votre fiche publique, vos disponibilités et votre dossier
                de vérification KYC.
              </p>
            )}
          </div>

          {kyc ? (
            <StatusBadge
              domain="verification"
              status={getKycStatusLabel(kyc.status)}
            />
          ) : null}
        </div>

        {kyc ? (
          kyc.verifiedBadge.isVerified ? (
            <VerifiedBadge
              mode="inline"
              explanation={
                kyc.verifiedBadge.verificationScopeFr ??
                FR_MESSAGES.glossary.verifiedBadge
              }
              checkedAt={
                kyc.verifiedBadge.verifiedAt
                  ? formatDateDouala(kyc.verifiedBadge.verifiedAt)
                  : undefined
              }
            />
          ) : (
            <p className="m-0 text-sm leading-5 text-muted">
              {FR_MESSAGES.glossary.verifiedBadge}
            </p>
          )
        ) : null}
      </Card>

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
      ) : authState === "unauth" ? (
        <div className="mx-auto max-w-[560px] py-4">
          <Card className="space-y-4 p-6 text-center">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-info-bg text-blue">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="type-section-title">Connexion requise</h2>
              <p className="m-0 text-sm leading-6 text-muted">
                {FR_MESSAGES.errors.unauthenticated} Connectez-vous pour accéder
                à votre espace professionnel CabinetPro.
              </p>
            </div>
            <div className="pt-1">
              <Link
                href="/connexion"
                className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-gold px-5 py-2.5 text-base leading-6 font-semibold text-navy no-underline hover:bg-accent-hover"
              >
                <span>Se connecter</span>
                <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </div>
      ) : authState === "forbidden" ? (
        <Alert variant="danger" title="Accès refusé">
          {FR_MESSAGES.errors.forbidden} Cet espace est réservé aux comptes
          professionnels.
        </Alert>
      ) : loadError ? (
        <Alert
          variant="danger"
          title="Impossible de charger votre espace"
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
          {loadError}
        </Alert>
      ) : profile && kyc ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Colonne gauche (7 cols) : Profil public */}
          <Card as="section" className="space-y-4 lg:col-span-7">
            <div className="space-y-1 border-b border-border pb-3">
              <h2 className="type-section-title">Profil public</h2>
              <p className="m-0 text-sm leading-5 text-muted">
                Informations affichées dans l’annuaire public SOS Juriste.
              </p>
            </div>

            {profileError ? (
              <Alert
                variant="danger"
                title="Enregistrement impossible"
                action={
                  profileConflict ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={RefreshCw}
                      onClick={() => setReloadTick((t) => t + 1)}
                    >
                      Recharger le profil
                    </Button>
                  ) : undefined
                }
              >
                {profileError}
              </Alert>
            ) : null}

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <TextField
                label="Nom affiché dans l’annuaire"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Barreau ou ordre professionnel"
                  helperText={FR_MESSAGES.glossary.barreau}
                  value={barAssociation}
                  onChange={(e) => setBarAssociation(e.target.value)}
                  optional
                />
                <TextField
                  label="Numéro d’inscription"
                  value={barNumber}
                  onChange={(e) => setBarNumber(e.target.value)}
                  optional
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Date de prestation de serment"
                  type="date"
                  helperText={FR_MESSAGES.glossary.oath}
                  value={oathDate}
                  onChange={(e) => setOathDate(e.target.value)}
                  optional
                />
                <TextField
                  label="Années d’expérience"
                  type="number"
                  min={0}
                  max={80}
                  value={yearsExperience}
                  onChange={(e) => setYearsExperience(e.target.value)}
                  optional
                />
              </div>

              <TextAreaField
                label="Présentation (en français)"
                rows={4}
                value={bioFr}
                onChange={(e) => setBioFr(e.target.value)}
                optional
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <p className="m-0 text-sm leading-5 font-semibold text-navy">
                    Langues de travail
                  </p>
                  <div className="flex flex-wrap gap-4">
                    {(["FR", "EN"] as Locale[]).map((loc) => (
                      <label
                        key={loc}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm leading-5"
                      >
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-blue"
                          checked={languages.includes(loc)}
                          onChange={() => toggleLanguage(loc)}
                        />
                        <span>{LOCALE_LABELS_FR[loc]}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="m-0 text-sm leading-5 font-semibold text-navy">
                    Modes de consultation
                  </p>
                  <div className="flex flex-wrap gap-4">
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm leading-5">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-blue"
                        checked={consultationModes.includes("IN_PERSON")}
                        onChange={() => toggleMode("IN_PERSON")}
                      />
                      <span>Au cabinet</span>
                    </label>
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm leading-5">
                      <input
                        type="checkbox"
                        className="h-5 w-5 accent-blue"
                        checked={consultationModes.includes("PHONE")}
                        onChange={() => toggleMode("PHONE")}
                      />
                      <span>Par téléphone</span>
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Honoraires indicatifs minimum (FCFA)"
                  type="number"
                  min={0}
                  step={1}
                  value={feeMin}
                  onChange={(e) => setFeeMin(e.target.value)}
                  optional
                />
                <TextField
                  label="Honoraires indicatifs maximum (FCFA)"
                  type="number"
                  min={0}
                  step={1}
                  value={feeMax}
                  onChange={(e) => setFeeMax(e.target.value)}
                  optional
                />
              </div>

              <TextField
                label="Précision sur les honoraires indicatifs"
                helperText={FR_MESSAGES.glossary.indicativeFees}
                value={feeNote}
                onChange={(e) => setFeeNote(e.target.value)}
                optional
              />

              {referentials && referentials.specialties.length > 0 ? (
                <div className="space-y-2">
                  <p className="m-0 text-sm leading-5 font-semibold text-navy">
                    Spécialités (10 maximum)
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {referentials.specialties.map((spec) => (
                      <label
                        key={spec.id}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm leading-5"
                      >
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-blue"
                          checked={specialtyIds.includes(spec.id)}
                          onChange={() =>
                            toggleSelection(spec.id, setSpecialtyIds)
                          }
                        />
                        <span>{spec.nameFr}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              {referentials && referentials.cities.length > 0 ? (
                <div className="space-y-2">
                  <p className="m-0 text-sm leading-5 font-semibold text-navy">
                    Villes d’intervention (10 maximum)
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {referentials.cities.map((city) => (
                      <label
                        key={city.id}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm leading-5"
                      >
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-blue"
                          checked={cityIds.includes(city.id)}
                          onChange={() => toggleSelection(city.id, setCityIds)}
                        />
                        <span>{city.nameFr}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}

              <SelectField
                label="Disponibilité actuelle"
                options={AVAILABILITY_OPTIONS}
                value={availabilityStatus}
                onChange={(e) =>
                  setAvailabilityStatus(e.target.value as AvailabilityStatus)
                }
                required
              />

              <div className="space-y-2 border-t border-border pt-3">
                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm leading-5 font-medium">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-blue"
                    checked={acceptingNewRequests}
                    onChange={(e) => setAcceptingNewRequests(e.target.checked)}
                  />
                  <span>Accepter de nouvelles demandes</span>
                </label>

                <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm leading-5 font-medium">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-blue"
                    checked={isPubliclyListed}
                    onChange={(e) => setIsPubliclyListed(e.target.checked)}
                  />
                  <span>
                    Afficher mon profil dans l’annuaire public{" "}
                    {FR_MESSAGES.brand.sosJuriste}
                  </span>
                </label>
              </div>

              <Button
                type="submit"
                variant="primary"
                loading={savingProfile}
                disabled={!isOnline}
              >
                Enregistrer le profil
              </Button>
            </form>
          </Card>

          {/* Colonne droite (5 cols) : Indisponibilités + Dépôt KYC */}
          <div className="space-y-6 lg:col-span-5">
            <Card as="section" className="space-y-4">
              <div className="space-y-1 border-b border-border pb-3">
                <h2 className="type-section-title">
                  Vérification KYC ({kyc.documents.length})
                </h2>
                <p className="m-0 text-sm leading-5 text-muted">
                  Déposez vos justificatifs pour obtenir le badge « Vérifié ».
                </p>
              </div>

              {kyc.decisionReason ? (
                <Alert
                  variant={
                    kyc.status === "REJETE" || kyc.status === "SUSPENDU"
                      ? "danger"
                      : "warn"
                  }
                  title="Message de l’équipe de vérification"
                >
                  {kyc.decisionReason}
                </Alert>
              ) : null}

              <SelectField
                label="Type de document"
                options={KYC_DOC_OPTIONS}
                value={docType}
                onChange={(e) =>
                  setDocType(e.target.value as KycDocumentType)
                }
                required
              />

              <FileUpload
                label="Fichier justificatif"
                acceptedFormats={["PDF", "JPG", "PNG"]}
                acceptAttribute=".pdf,.jpg,.jpeg,.png"
                maxSizeMb={10}
                allowCamera
                status={uploadStatus}
                progress={uploadProgress}
                fileName={uploadFileName}
                errorMessage={uploadError}
                onFileSelect={handleUploadFile}
                onRetry={
                  lastSelectedFile
                    ? () => handleUploadFile(lastSelectedFile)
                    : undefined
                }
                disabled={!isOnline}
              />

              {kyc.documents.length === 0 ? (
                <EmptyState description="Aucun justificatif déposé pour le moment." />
              ) : (
                <ul className="m-0 list-none space-y-2 border-t border-border pt-3 p-0">
                  {kyc.documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 last:border-b-0 last:pb-0"
                    >
                      <div className="space-y-0.5">
                        <p className="m-0 text-sm leading-5 font-semibold text-navy">
                          {KYC_DOC_TYPE_LABELS_FR[doc.docType]}
                        </p>
                        <p className="m-0 text-sm leading-5 text-muted">
                          {doc.originalFilename} · déposé le{" "}
                          {formatDateDouala(doc.uploadedAt)}
                        </p>
                      </div>
                      <span className="text-sm leading-5 text-muted">
                        {doc.scanStatus === "CLEAN"
                          ? "Contrôle sécurité réussi"
                          : doc.scanStatus === "INFECTED"
                            ? "Fichier bloqué"
                            : "Contrôle sécurité en cours"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {kycError ? <Alert variant="danger">{kycError}</Alert> : null}

              {(kyc.status === "INCOMPLET" ||
                kyc.status === "COMPLEMENT_DEMANDE") &&
              kyc.documents.length > 0 ? (
                <Button
                  variant="secondary"
                  icon={Send}
                  loading={submittingKyc}
                  disabled={!isOnline}
                  onClick={handleSubmitKyc}
                  fullWidth
                >
                  Soumettre le dossier pour vérification
                </Button>
              ) : null}
            </Card>

            <Card as="section" className="space-y-4">
              <div className="space-y-1 border-b border-border pb-3">
                <h2 className="type-section-title">
                  Indisponibilités ({profile.unavailabilities.length})
                </h2>
                <p className="m-0 text-sm leading-5 text-muted">
                  Déclarez une période d’indisponibilité ou de congé.
                </p>
              </div>

              {unavailError ? (
                <Alert variant="danger">{unavailError}</Alert>
              ) : null}

              <form onSubmit={handleAddUnavailability} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <TextField
                    label="Date de début"
                    type="date"
                    value={unavailStart}
                    onChange={(e) => setUnavailStart(e.target.value)}
                    required
                  />
                  <TextField
                    label="Date de fin"
                    type="date"
                    value={unavailEnd}
                    onChange={(e) => setUnavailEnd(e.target.value)}
                    required
                  />
                </div>

                <TextField
                  label="Motif affiché publiquement"
                  placeholder="Ex. Congés annuels, audience hors ville"
                  value={unavailReason}
                  onChange={(e) => setUnavailReason(e.target.value)}
                  optional
                />

                <Button
                  type="submit"
                  variant="secondary"
                  loading={savingUnavail}
                  disabled={!isOnline}
                >
                  Ajouter l’indisponibilité
                </Button>
              </form>

              {profile.unavailabilities.length === 0 ? (
                <EmptyState description="Aucune période d’indisponibilité enregistrée." />
              ) : (
                <ul className="m-0 list-none space-y-2 border-t border-border pt-3 p-0">
                  {profile.unavailabilities.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-border bg-surface p-3"
                    >
                      <div className="space-y-0.5">
                        <p className="m-0 text-sm leading-5 font-semibold text-navy tabular-nums">
                          Du {formatDateDouala(item.startsAt)} au{" "}
                          {formatDateDouala(item.endsAt)}
                        </p>
                        {item.reasonPublic ? (
                          <p className="m-0 text-sm leading-5 text-muted">
                            {item.reasonPublic}
                          </p>
                        ) : null}
                      </div>

                      <Button
                        variant="danger"
                        size="sm"
                        icon={Trash2}
                        onClick={() => handleDeleteUnavailability(item.id)}
                      >
                        Supprimer
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : null}

      <Toast
        open={Boolean(toastMessage)}
        message={toastMessage ?? ""}
        onClose={() => setToastMessage(null)}
      />
    </div>
  );
}
