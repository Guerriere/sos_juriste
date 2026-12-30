"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";
import {
  AdminKycDecisionSchema,
  KYC_STATUS_META,
  type KycStatus,
  type PaginatedResponse,
} from "@sos/shared";
import {
  Alert,
  Button,
  Card,
  DataList,
  Dialog,
  EmptyState,
  SelectField,
  Skeleton,
  StatusBadge,
  TextAreaField,
  TextField,
  Toast,
} from "@/components/ui";
import {
  apiClient,
  ApiClientError,
  type AdminKycSummaryDto,
} from "@/lib/api";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import {
  FR_MESSAGES,
  KYC_DOC_TYPE_LABELS_FR,
  PROFESSION_LABELS_FR,
  formatDateDouala,
  getKycStatusLabel,
} from "@/messages/fr";

type DecisionType = "VALIDE" | "COMPLEMENT_DEMANDE" | "REJETE" | "SUSPENDU";

const KYC_FILTER_OPTIONS = (Object.keys(KYC_STATUS_META) as KycStatus[]).map(
  (status) => ({
    value: status,
    label: KYC_STATUS_META[status].labelFr,
  }),
);

const DECISION_LABELS: Record<DecisionType, string> = {
  VALIDE: "Approuver la vérification",
  COMPLEMENT_DEMANDE: "Demander un complément",
  REJETE: "Rejeter la vérification",
  SUSPENDU: "Suspendre",
};

export default function AdminKycPage() {
  const isOnline = useOnlineStatus();

  const [statusFilter, setStatusFilter] = useState<KycStatus | "">("SOUMIS");
  const [page, setPage] = useState(1);
  const [data, setData] =
    useState<PaginatedResponse<AdminKycSummaryDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [authState, setAuthState] = useState<"ok" | "unauth" | "forbidden">(
    "ok",
  );
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Dossier en cours d'examen
  const [selectedDossier, setSelectedDossier] =
    useState<AdminKycSummaryDto | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);

  // Dialog de décision
  const [pendingDecision, setPendingDecision] = useState<DecisionType | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [publicNote, setPublicNote] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [submittingDecision, setSubmittingDecision] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOnline) return;

    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setError(null);
      setAuthState("ok");
    });

    apiClient
      .getAdminKycList(
        {
          status: statusFilter || undefined,
          page,
          pageSize: 20,
        },
        controller.signal,
      )
      .then((res) => setData(res))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (err instanceof ApiClientError) {
          if (err.status === 401) {
            setAuthState("unauth");
            return;
          }
          if (err.status === 403 || err.code === "MFA_REQUIRED") {
            setAuthState("forbidden");
            setError(err.message);
            return;
          }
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
  }, [isOnline, page, reloadTick, statusFilter]);

  const handleOpenDocument = async (dossierId: string, docId: string) => {
    setDownloadError(null);
    setDownloadingDocId(docId);
    try {
      const res = await apiClient.getAdminKycDocumentDownload(dossierId, docId);
      window.open(res.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setDownloadError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    } finally {
      setDownloadingDocId(null);
    }
  };

  const openDecisionDialog = (decision: DecisionType) => {
    setPendingDecision(decision);
    setReason("");
    setPublicNote("");
    setValidUntil("");
    setDecisionError(null);
  };

  const handleConfirmDecision = async () => {
    if (!selectedDossier || !pendingDecision) return;
    setDecisionError(null);

    const parsed = AdminKycDecisionSchema.safeParse({
      decision: pendingDecision,
      reason: reason.trim() || null,
      publicNote: publicNote.trim() || null,
      validUntil: validUntil
        ? new Date(`${validUntil}T23:59:59.000Z`).toISOString()
        : null,
      version: selectedDossier.version,
    });

    if (!parsed.success) {
      setDecisionError(
        parsed.error.issues[0]?.message ?? FR_MESSAGES.errors.generic,
      );
      return;
    }

    setSubmittingDecision(true);
    try {
      const updated = await apiClient.submitAdminKycDecision(
        selectedDossier.id,
        parsed.data,
      );
      setSelectedDossier(updated);
      setPendingDecision(null);
      setToastMessage("La décision KYC a été enregistrée.");
      setReloadTick((t) => t + 1);
    } catch (err) {
      setDecisionError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    } finally {
      setSubmittingDecision(false);
    }
  };

  const requiresReason =
    pendingDecision === "COMPLEMENT_DEMANDE" ||
    pendingDecision === "REJETE" ||
    pendingDecision === "SUSPENDU";

  return (
    <div className="mx-auto w-full max-w-[1320px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <Card as="section" className="space-y-2 p-5 sm:p-6">
        <h1 className="type-page-title">File de vérification KYC</h1>
        <p className="m-0 max-w-prose text-base leading-6 text-muted">
          Contrôle manuel des justificatifs professionnels pour l’attribution du
          badge « Vérifié ». Chaque consultation de pièce est journalisée.
        </p>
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

      {authState === "unauth" ? (
        <Alert
          variant="info"
          title="Connexion requise"
          action={
            <Link
              href="/connexion"
              className="ui-transition inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-gold px-4 py-2 text-base leading-6 font-semibold text-navy no-underline hover:opacity-90"
            >
              Se connecter
            </Link>
          }
        >
          {FR_MESSAGES.errors.unauthenticated}
        </Alert>
      ) : authState === "forbidden" ? (
        <Alert variant="danger" title="Accès refusé">
          {error || FR_MESSAGES.errors.forbidden}
        </Alert>
      ) : (
        <>
          <Card className="grid grid-cols-1 gap-4 sm:grid-cols-[18rem_1fr] sm:items-end">
            <SelectField
              label="Filtrer par statut"
              placeholderOption="Tous les statuts"
              options={KYC_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as KycStatus | "");
                setPage(1);
              }}
              optional
            />
          </Card>

          {error ? (
            <Alert
              variant="danger"
              title="Impossible de charger la file KYC"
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
            <div className="space-y-3">
              <Skeleton variant="row" />
              <Skeleton variant="row" />
              <Skeleton variant="row" />
            </div>
          ) : data ? (
            <div className="space-y-4">
              <DataList
                caption="Dossiers de vérification KYC"
                rows={data.items}
                getRowKey={(row) => row.id}
                emptyState={
                  <EmptyState
                    description="Aucun dossier ne correspond à ce statut."
                    action={
                      statusFilter ? (
                        <Button
                          variant="secondary"
                          onClick={() => setStatusFilter("")}
                        >
                          Afficher tous les statuts
                        </Button>
                      ) : undefined
                    }
                  />
                }
                columns={[
                  {
                    key: "name",
                    label: "Professionnel",
                    isRowHeader: true,
                    render: (row) => (
                      <div>
                        <div>{row.displayName}</div>
                        <div className="text-sm font-normal text-muted">
                          {PROFESSION_LABELS_FR[row.profession]}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    label: "Statut",
                    render: (row) => (
                      <StatusBadge
                        domain="verification"
                        status={getKycStatusLabel(row.status)}
                      />
                    ),
                  },
                  {
                    key: "submitted",
                    label: "Soumis le",
                    render: (row) =>
                      row.submittedAt
                        ? formatDateDouala(row.submittedAt, true)
                        : "Non soumis",
                  },
                  {
                    key: "docs",
                    label: "Pièces",
                    align: "right",
                    render: (row) => String(row.documents.length),
                  },
                  {
                    key: "action",
                    label: "Action",
                    align: "right",
                    render: (row) => (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={ShieldCheck}
                        onClick={() => {
                          setSelectedDossier(row);
                          setDownloadError(null);
                        }}
                      >
                        Examiner
                      </Button>
                    ),
                  },
                ]}
              />

              {data.pagination.totalPages > 1 ? (
                <nav
                  aria-label="Pagination des dossiers KYC"
                  className="flex flex-wrap items-center justify-between gap-3"
                >
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={ChevronLeft}
                    disabled={!data.pagination.hasPreviousPage}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Page précédente
                  </Button>
                  <span className="text-sm leading-5 text-muted tabular-nums">
                    Page {data.pagination.page} sur{" "}
                    {data.pagination.totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={ChevronRight}
                    iconPosition="right"
                    disabled={!data.pagination.hasNextPage}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Page suivante
                  </Button>
                </nav>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      {/* Fenêtre d'examen d'un dossier */}
      <Dialog
        open={Boolean(selectedDossier) && !pendingDecision}
        onClose={() => setSelectedDossier(null)}
        title={selectedDossier ? selectedDossier.displayName : "Dossier KYC"}
        description={
          selectedDossier
            ? `${PROFESSION_LABELS_FR[selectedDossier.profession]}${
                selectedDossier.barAssociation
                  ? ` — ${selectedDossier.barAssociation}`
                  : ""
              }`
            : undefined
        }
        size="lg"
      >
        {selectedDossier ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm leading-5 font-semibold text-navy">
                Statut actuel :
              </span>
              <StatusBadge
                domain="verification"
                status={getKycStatusLabel(selectedDossier.status)}
              />
            </div>

            {downloadError ? (
              <Alert variant="danger">{downloadError}</Alert>
            ) : null}

            <div className="space-y-2">
              <h3 className="type-card-title">
                Pièces justificatives ({selectedDossier.documents.length})
              </h3>
              {selectedDossier.documents.length === 0 ? (
                <p className="m-0 text-sm leading-5 text-muted">
                  Aucune pièce déposée.
                </p>
              ) : (
                <ul className="m-0 list-none space-y-2 p-0">
                  {selectedDossier.documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border p-3"
                    >
                      <div className="space-y-0.5">
                        <p className="m-0 text-sm leading-5 font-semibold text-navy">
                          {KYC_DOC_TYPE_LABELS_FR[doc.docType]}
                        </p>
                        <p className="m-0 text-sm leading-5 text-muted">
                          {doc.originalFilename} ·{" "}
                          {doc.scanStatus === "CLEAN"
                            ? "Contrôle sécurité réussi"
                            : doc.scanStatus === "INFECTED"
                              ? "Fichier infecté (bloqué)"
                              : "Contrôle sécurité en attente"}
                        </p>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        icon={ExternalLink}
                        loading={downloadingDocId === doc.id}
                        disabled={doc.scanStatus !== "CLEAN" || !isOnline}
                        onClick={() =>
                          handleOpenDocument(selectedDossier.id, doc.id)
                        }
                      >
                        Consulter
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <h3 className="type-card-title">Décision manuelle</h3>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  onClick={() => openDecisionDialog("VALIDE")}
                >
                  {DECISION_LABELS.VALIDE}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => openDecisionDialog("COMPLEMENT_DEMANDE")}
                >
                  {DECISION_LABELS.COMPLEMENT_DEMANDE}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => openDecisionDialog("REJETE")}
                >
                  {DECISION_LABELS.REJETE}
                </Button>
                <Button
                  variant="danger"
                  onClick={() => openDecisionDialog("SUSPENDU")}
                >
                  {DECISION_LABELS.SUSPENDU}
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* Fenêtre de confirmation + motif de décision */}
      <Dialog
        open={Boolean(pendingDecision)}
        onClose={() => setPendingDecision(null)}
        title={
          pendingDecision ? DECISION_LABELS[pendingDecision] : "Décision KYC"
        }
        description={selectedDossier?.displayName}
        variant={
          pendingDecision === "REJETE" || pendingDecision === "SUSPENDU"
            ? "destructive"
            : "default"
        }
        confirmLabel={
          pendingDecision ? DECISION_LABELS[pendingDecision] : "Confirmer"
        }
        onConfirm={handleConfirmDecision}
        confirmLoading={submittingDecision}
      >
        <div className="space-y-4">
          {decisionError ? (
            <Alert variant="danger">{decisionError}</Alert>
          ) : null}

          <TextAreaField
            label="Motif de la décision"
            helperText={
              requiresReason
                ? "Obligatoire (5 caractères minimum). Ce motif est communiqué au professionnel."
                : "Facultatif pour une approbation."
            }
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required={requiresReason}
            optional={!requiresReason}
          />

          {pendingDecision === "VALIDE" ? (
            <>
              <TextField
                label="Mention publique du badge « Vérifié »"
                placeholder="Ex. Inscription au barreau et identité contrôlées."
                value={publicNote}
                onChange={(e) => setPublicNote(e.target.value)}
                optional
              />
              <TextField
                label="Date d’expiration de la vérification"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                optional
              />
            </>
          ) : null}
        </div>
      </Dialog>

      <Toast
        open={Boolean(toastMessage)}
        message={toastMessage ?? ""}
        onClose={() => setToastMessage(null)}
      />
    </div>
  );
}
