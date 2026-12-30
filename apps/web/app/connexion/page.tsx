"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  OtpRequestSchema,
  OtpVerifySchema,
  RegisterSchema,
  type AuthUser,
  type OtpPurpose,
} from "@sos/shared";
import {
  Alert,
  Button,
  Card,
  SelectField,
  Tabs,
  TextField,
} from "@/components/ui";
import { apiClient, ApiClientError } from "@/lib/api";
import { useOnlineStatus } from "@/lib/useOnlineStatus";
import { FR_MESSAGES } from "@/messages/fr";

type AuthStep = "FORM" | "OTP";

export default function ConnexionPage() {
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<"login" | "register">("login");
  const [step, setStep] = useState<AuthStep>("FORM");
  const [otpPurpose, setOtpPurpose] = useState<OtpPurpose>("LOGIN");
  const [authenticatedUser, setAuthenticatedUser] =
    useState<AuthUser | null>(null);

  // Connexion
  const [loginEmail, setLoginEmail] = useState("");

  // Inscription
  const [role, setRole] = useState<"JUSTICIABLE" | "PROFESSIONNEL">(
    "JUSTICIABLE",
  );
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [acceptCgu, setAcceptCgu] = useState(false);
  const [acceptPrivacyPolicy, setAcceptPrivacyPolicy] = useState(false);

  // OTP
  const [otpDestination, setOtpDestination] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // États
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const resetMessages = () => {
    setError(null);
    setFieldErrors({});
  };

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    resetMessages();

    const parsed = OtpRequestSchema.safeParse({
      channel: "EMAIL",
      destination: loginEmail,
      purpose: "LOGIN",
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "loginEmail");
        nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.requestOtp(parsed.data);
      setOtpDestination(parsed.data.destination);
      setOtpPurpose("LOGIN");
      setOtpCode("");
      setInfoMessage(res.message);
      setStep("OTP");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    resetMessages();

    const parsed = RegisterSchema.safeParse({
      email: regEmail,
      phone: phone.trim() ? phone.trim() : null,
      firstName,
      lastName,
      preferredLocale: "FR",
      role,
      acceptCgu,
      acceptPrivacyPolicy,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.register(parsed.data);
      setOtpDestination(parsed.data.email);
      setOtpPurpose("VERIFY_EMAIL");
      setOtpCode("");
      setInfoMessage(res.message);
      setStep("OTP");
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    resetMessages();

    const parsed = OtpVerifySchema.safeParse({
      channel: "EMAIL",
      destination: otpDestination,
      purpose: otpPurpose,
      code: otpCode,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "code");
        nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.verifyOtp(parsed.data);
      setAuthenticatedUser(res.user);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    resetMessages();
    setSubmitting(true);
    try {
      const res = await apiClient.requestOtp({
        channel: "EMAIL",
        destination: otpDestination,
        purpose: otpPurpose,
      });
      setInfoMessage(res.message);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : FR_MESSAGES.errors.generic,
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (authenticatedUser) {
    const isPro = authenticatedUser.roles.includes("PROFESSIONNEL");
    const isAdmin = authenticatedUser.roles.includes("ADMIN_SOS");

    return (
      <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[640px] space-y-6">
          <h1 className="type-page-title">Vous êtes connecté</h1>

          <Alert
            variant="ok"
            title={`Bienvenue, ${authenticatedUser.firstName}`}
          >
            Votre session est active. Choisissez votre destination ci-dessous.
          </Alert>

          <Card className="space-y-3">
            <div className="flex flex-col gap-3">
              {isPro ? (
                <Link
                  href="/espace-pro"
                  className="ui-transition inline-flex min-h-11 items-center justify-between rounded-[var(--radius-control)] bg-gold px-4 py-2 text-base leading-6 font-semibold text-navy no-underline hover:bg-accent-hover"
                >
                  <span>Accéder à mon espace professionnel</span>
                  <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                </Link>
              ) : null}

              {isAdmin ? (
                <Link
                  href="/admin/kyc"
                  className="ui-transition inline-flex min-h-11 items-center justify-between rounded-[var(--radius-control)] border border-border-input bg-card px-4 py-2 text-base leading-6 font-semibold text-navy no-underline hover:bg-neutral-bg"
                >
                  <span>Ouvrir la file de vérification KYC</span>
                  <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
                </Link>
              ) : null}

              <Link
                href="/annuaire"
                className="ui-transition inline-flex min-h-11 items-center justify-between rounded-[var(--radius-control)] border border-border-input bg-card px-4 py-2 text-base leading-6 font-semibold text-navy no-underline hover:bg-neutral-bg"
              >
                <span>Parcourir l’annuaire</span>
                <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Colonne gauche marine */}
        <aside className="on-navy space-y-6 rounded-[var(--radius-card)] bg-navy p-6 text-card shadow-[var(--shadow-card)] sm:p-8 lg:col-span-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-card/20 bg-card/10 px-3 py-1 text-sm leading-5 font-semibold text-card">
            <ShieldCheck className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
            <span>Accès sécurisé sans mot de passe</span>
          </div>

          <div className="space-y-3">
            <h2 className="m-0 text-xl leading-7 font-bold text-card">
              Un seul compte pour SOS Juriste et CabinetPro
            </h2>
            <p className="m-0 text-sm leading-6 text-card/85">
              Connectez-vous simplement avec votre adresse e-mail et un code à
              usage unique à 6 chiffres valable 5 minutes.
            </p>
          </div>

          <ul className="m-0 list-none space-y-3 p-0 text-sm leading-5 text-card/90">
            <li className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-gold"
                aria-hidden="true"
              />
              <span>
                Aucun mot de passe à retenir ni risque de réutilisation.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Lock
                className="mt-0.5 h-5 w-5 shrink-0 text-gold"
                aria-hidden="true"
              />
              <span>{FR_MESSAGES.glossary.contactPrivacy}</span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck
                className="mt-0.5 h-5 w-5 shrink-0 text-gold"
                aria-hidden="true"
              />
              <span>
                Professionnels du droit : gérez votre fiche publique et votre
                dossier de vérification KYC.
              </span>
            </li>
          </ul>
        </aside>

        {/* Colonne droite formulaire */}
        <section className="space-y-6 lg:col-span-7">
          <header className="space-y-2">
            <h1 className="type-page-title">
              {step === "OTP"
                ? "Saisissez votre code de vérification"
                : "Accéder à votre compte"}
            </h1>
            <p className="m-0 text-base leading-6 text-muted">
              Connexion sécurisée par code à usage unique envoyé par e-mail.
            </p>
          </header>

          {!isOnline ? (
            <Alert variant="warn" title={FR_MESSAGES.errors.offlineTitle}>
              {FR_MESSAGES.errors.offlineDescription}
            </Alert>
          ) : null}

          {error ? (
            <Alert variant="danger" title="Action impossible">
              {error}
            </Alert>
          ) : null}

          {step === "OTP" ? (
            <Card className="space-y-4">
              {infoMessage ? <Alert variant="info">{infoMessage}</Alert> : null}

              <p className="m-0 text-sm leading-5 text-muted">
                Un code à 6 chiffres a été envoyé à{" "}
                <strong className="text-navy">{otpDestination}</strong>. Il
                reste valable 5 minutes (5 essais maximum).
              </p>

              <form onSubmit={handleOtpSubmit} className="space-y-4" noValidate>
                <TextField
                  label="Code à 6 chiffres"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, ""))
                  }
                  error={fieldErrors.code}
                  required
                />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <Button
                    type="submit"
                    variant="primary"
                    icon={KeyRound}
                    loading={submitting}
                    disabled={!isOnline}
                  >
                    Vérifier et se connecter
                  </Button>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={RotateCcw}
                      disabled={submitting || !isOnline}
                      onClick={handleResendOtp}
                    >
                      Renvoyer un code
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        resetMessages();
                        setStep("FORM");
                      }}
                    >
                      Modifier l’adresse e-mail
                    </Button>
                  </div>
                </div>
              </form>
            </Card>
          ) : (
            <Tabs
              ariaLabel="Connexion ou création de compte"
              activeTabId={activeTab}
              onChange={(tabId) => {
                resetMessages();
                setActiveTab(tabId as "login" | "register");
              }}
              tabs={[
                {
                  id: "login",
                  label: "Se connecter",
                  content: (
                    <Card className="space-y-4">
                      <form
                        onSubmit={handleLoginSubmit}
                        className="space-y-4"
                        noValidate
                      >
                        <TextField
                          label="Adresse e-mail"
                          type="email"
                          autoComplete="email"
                          placeholder="nom@exemple.cm"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          error={fieldErrors.destination}
                          required
                        />

                        <Button
                          type="submit"
                          variant="primary"
                          icon={Mail}
                          loading={submitting}
                          disabled={!isOnline}
                          fullWidth
                        >
                          Recevoir le code par e-mail
                        </Button>
                      </form>

                      <p className="m-0 border-t border-border pt-3 text-sm leading-5 text-muted">
                        Vous êtes professionnel du droit ? Après connexion,
                        accédez directement à{" "}
                        <Link
                          href="/espace-pro"
                          className="font-semibold text-blue"
                        >
                          votre espace professionnel
                        </Link>
                        .
                      </p>
                    </Card>
                  ),
                },
                {
                  id: "register",
                  label: "Créer un compte",
                  content: (
                    <Card className="space-y-4">
                      <form
                        onSubmit={handleRegisterSubmit}
                        className="space-y-4"
                        noValidate
                      >
                        <SelectField
                          label="Vous êtes"
                          options={[
                            {
                              value: "JUSTICIABLE",
                              label:
                                "Un particulier ou une entreprise (justiciable)",
                            },
                            {
                              value: "PROFESSIONNEL",
                              label: "Un professionnel du droit (CabinetPro)",
                            },
                          ]}
                          value={role}
                          onChange={(e) =>
                            setRole(
                              e.target.value as "JUSTICIABLE" | "PROFESSIONNEL",
                            )
                          }
                          required
                        />

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <TextField
                            label="Prénom"
                            autoComplete="given-name"
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            error={fieldErrors.firstName}
                            required
                          />

                          <TextField
                            label="Nom"
                            autoComplete="family-name"
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            error={fieldErrors.lastName}
                            required
                          />
                        </div>

                        <TextField
                          label="Adresse e-mail"
                          type="email"
                          autoComplete="email"
                          placeholder="nom@exemple.cm"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          error={fieldErrors.email}
                          required
                        />

                        <TextField
                          label="Téléphone"
                          type="tel"
                          autoComplete="tel"
                          placeholder="+2376XXXXXXXX"
                          helperText="Format international recommandé (ex. +2376XXXXXXXX)."
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          error={fieldErrors.phone}
                          optional
                        />

                        <div className="space-y-2 border-t border-border pt-3">
                          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-5 text-text">
                            <input
                              type="checkbox"
                              className="mt-1 h-5 w-5 shrink-0 accent-blue"
                              checked={acceptCgu}
                              onChange={(e) => setAcceptCgu(e.target.checked)}
                            />
                            <span>
                              J’accepte les Conditions Générales d’Utilisation
                              de {FR_MESSAGES.brand.sosJuriste}.
                            </span>
                          </label>
                          {fieldErrors.acceptCgu ? (
                            <p className="m-0 text-sm leading-5 font-medium text-danger">
                              {fieldErrors.acceptCgu}
                            </p>
                          ) : null}

                          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-5 text-text">
                            <input
                              type="checkbox"
                              className="mt-1 h-5 w-5 shrink-0 accent-blue"
                              checked={acceptPrivacyPolicy}
                              onChange={(e) =>
                                setAcceptPrivacyPolicy(e.target.checked)
                              }
                            />
                            <span>
                              J’accepte la politique de confidentialité et de
                              protection des données personnelles.
                            </span>
                          </label>
                          {fieldErrors.acceptPrivacyPolicy ? (
                            <p className="m-0 text-sm leading-5 font-medium text-danger">
                              {fieldErrors.acceptPrivacyPolicy}
                            </p>
                          ) : null}
                        </div>

                        <Button
                          type="submit"
                          variant="primary"
                          loading={submitting}
                          disabled={!isOnline}
                          fullWidth
                        >
                          Créer mon compte
                        </Button>
                      </form>
                    </Card>
                  ),
                },
              ]}
            />
          )}
        </section>
      </div>
    </div>
  );
}
