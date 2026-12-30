import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calculator,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Landmark,
  Lock,
  MapPin,
  Search,
  Shield,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import type { ProfessionType } from "@sos/shared";
import { Card } from "@/components/ui";
import { QuickSearchForm } from "@/components/home/QuickSearchForm";
import { FR_MESSAGES, PROFESSION_LABELS_FR } from "@/messages/fr";

interface ProfessionCardInfo {
  key: ProfessionType;
  icon: LucideIcon;
}

const PROFESSIONS: ProfessionCardInfo[] = [
  { key: "AVOCAT", icon: Shield },
  { key: "NOTAIRE", icon: FileText },
  { key: "HUISSIER", icon: ClipboardCheck },
  { key: "EXPERT_COMPTABLE", icon: Calculator },
  { key: "FISCALISTE", icon: Landmark },
  { key: "JURISTE_CONSEIL", icon: BookOpen },
];

const TRUST_POINTS = [
  { label: FR_MESSAGES.home.hero.trustPoints[0], icon: CheckCircle2 },
  { label: FR_MESSAGES.home.hero.trustPoints[1], icon: Search },
  { label: FR_MESSAGES.home.hero.trustPoints[2], icon: MapPin },
] as const;

export default function HomePage() {
  const home = FR_MESSAGES.home;

  return (
    <div className="mx-auto w-full max-w-[1360px] space-y-12 px-4 py-8 sm:px-6 lg:px-10">
      <div className="space-y-4">
        <section
          aria-label={home.hero.accessibleName}
          className="on-navy flex flex-col justify-center gap-6 rounded-[var(--radius-card)] bg-navy p-6 text-card sm:p-8 lg:p-10"
        >
          <div className="inline-flex max-w-full items-center gap-2 self-start rounded-full border border-card/20 bg-card/10 px-3 py-2 text-sm leading-5 font-semibold text-card">
            <ShieldCheck className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
            <span>{home.hero.trustLabel}</span>
          </div>

          <div className="max-w-4xl space-y-4">
            <h1 className="type-hero-title font-serif text-card">
              {home.hero.titleBefore}
              <span className="text-gold">{home.hero.titleEmphasis}</span>
              {home.hero.titleAfter}
            </h1>
            <p className="m-0 max-w-2xl text-base leading-7 text-card/85 sm:text-lg">
              {home.hero.description}
            </p>
          </div>

          <ul className="m-0 flex list-none flex-wrap items-center gap-x-6 gap-y-3 p-0 text-sm leading-5 font-medium text-card/90">
            {TRUST_POINTS.map(({ label, icon: Icon }) => (
              <li key={label} className="inline-flex items-center gap-2">
                <Icon
                  className="h-5 w-5 shrink-0 text-gold"
                  aria-hidden="true"
                />
                <span>{label}</span>
              </li>
            ))}
          </ul>

          <div>
            <Link
              href="/annuaire"
              className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-gold px-4 py-2 text-base leading-6 font-semibold text-navy no-underline hover:bg-accent-hover"
            >
              <span>{home.hero.directoryAction}</span>
              <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>
        <QuickSearchForm />
      </div>

      {/* Grille des 6 professions */}
      <section aria-labelledby="professions-title" className="space-y-6">
        <div className="max-w-3xl space-y-2">
          <h2 id="professions-title" className="type-section-title">
            {home.professions.title}
          </h2>
          <p className="m-0 text-base leading-6 text-muted">
            {home.professions.description}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PROFESSIONS.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.key}
                href={`/annuaire?profession=${item.key}`}
                className="flex h-full flex-col justify-between gap-4 p-4"
              >
                <div className="space-y-4">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] bg-info-bg text-blue">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="space-y-1">
                    <h3 className="type-card-title">
                      {PROFESSION_LABELS_FR[item.key]}
                    </h3>
                    <p className="m-0 text-sm leading-5 text-muted">
                      {home.professions.descriptions[item.key]}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-sm leading-5 font-semibold text-blue">
                  <span>{home.professions.action}</span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                </span>
              </Card>
            );
          })}
        </div>
      </section>

      <section
        aria-label={home.professional.sectionLabel}
        className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch"
      >
        <div className="space-y-4 lg:col-span-7">
          <h2 className="type-section-title">{home.steps.title}</h2>
          <ol className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-3">
            {home.steps.items.map((step) => (
              <li
                key={step.number}
                className="flex flex-col gap-3 border-t border-border pt-4"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-info-bg text-base leading-6 font-bold text-blue tabular-nums">
                  {step.number}
                </span>
                <h3 className="type-card-title">{step.title}</h3>
                <p className="m-0 text-sm leading-5 text-muted">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <aside className="on-navy flex flex-col justify-between gap-6 rounded-[var(--radius-card)] bg-navy p-6 text-card sm:p-8 lg:col-span-5">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 text-sm leading-5 font-semibold text-gold">
              <Briefcase className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{FR_MESSAGES.brand.cabinetPro}</span>
            </div>
            <h2 className="m-0 text-xl leading-7 font-bold text-card">
              {home.professional.title}
            </h2>
            <p className="m-0 text-sm leading-6 text-card/85">
              {home.professional.description}
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/espace-pro"
                className="ui-transition inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] bg-card px-4 py-2 text-sm leading-5 font-semibold text-navy no-underline hover:bg-surface"
              >
                <span>{home.professional.accessAction}</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              <Link
                href="/connexion"
                className="ui-transition inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-card/30 px-4 py-2 text-sm leading-5 font-semibold text-card no-underline hover:bg-card/10"
              >
                <span>{home.professional.loginAction}</span>
              </Link>
            </div>

            <div className="flex items-start gap-2 border-t border-card/15 pt-3 text-sm leading-5 text-card/75">
              <Lock
                className="mt-0.5 h-4 w-4 shrink-0 text-gold"
                aria-hidden="true"
              />
              <p className="m-0">{FR_MESSAGES.glossary.contactPrivacy}</p>
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
