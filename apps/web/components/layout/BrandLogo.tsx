import Link from "next/link";

interface BrandLogoProps {
  compact?: boolean;
  darkSurface?: boolean;
}

export function BrandLogo({
  compact = false,
  darkSurface = true,
}: BrandLogoProps) {
  return (
    <Link
      href="/"
      className={[
        "ui-transition inline-flex min-h-11 items-center gap-3 rounded-[var(--radius-control)] no-underline hover:opacity-90",
        darkSurface ? "text-card" : "text-navy",
      ].join(" ")}
    >
      <span
        className={[
          "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)]",
          darkSurface ? "bg-card/10 text-card" : "bg-navy text-card",
        ].join(" ")}
      >
        {/* Logotype géométrique sobre : colonnes / palais de justice */}
        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3 8.5L12 4L21 8.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5 10.5H19"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <path
            d="M7 10.5V17.5M12 10.5V17.5M17 10.5V17.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M4 20H20"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="6.5" r="1.25" className="fill-gold" />
        </svg>
      </span>

      <span className="flex flex-col">
        <span className="text-lg leading-6 tracking-tight">
          <span className="font-bold">SOS</span>{" "}
          <span className="font-serif font-semibold text-gold">Juriste</span>
        </span>
        {!compact ? (
          <span
            className={[
              "text-sm leading-5",
              darkSurface ? "text-card/75" : "text-muted",
            ].join(" ")}
          >
            S’informer. Consulter. Agir.
          </span>
        ) : null}
      </span>
    </Link>
  );
}
